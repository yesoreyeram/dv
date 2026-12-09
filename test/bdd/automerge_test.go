package bdd

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/cucumber/godog"

	"github.com/yesoreyeram/dv/internal/automerge"
)

// TestRepoAutomationFeatures executes features/repo against the merge bot's decision
// (NFR-MAINT-006 AC6) and the CI supply-chain policy (NFR-SEC-015 AC5).
func TestRepoAutomationFeatures(t *testing.T) {
	suite := godog.TestSuite{
		Name: "repo",
		ScenarioInitializer: func(sc *godog.ScenarioContext) {
			initializeAutomergeScenario(sc)
			initializeCIPolicyScenario(sc)
			initializeToolchainScenario(sc)
		},
		Options: &godog.Options{
			Format:   "pretty",
			Paths:    []string{"../../features/repo"},
			Strict:   true,
			TestingT: t,
		},
	}
	if suite.Run() != 0 {
		t.Fatal("repo feature suite failed")
	}
}

type mergeWorld struct {
	policy   automerge.Policy
	run      automerge.Run
	pr       automerge.PullRequest
	checks   []automerge.CheckRun
	decision automerge.Decision

	// Runner scenarios (NFR-MAINT-006 AC8/AC9) talk to a fake GitHub.
	compareFails  bool
	dispatchFails bool
	ranRunner     bool
	runErr        error
	mu            sync.Mutex
	mergeCalls    int
	dispatches    []string
	concurrency   automerge.Concurrency
}

func initializeAutomergeScenario(sc *godog.ScenarioContext) {
	w := &mergeWorld{}
	setCheck := func(name, status, conclusion string) {
		for i := range w.checks {
			if w.checks[i].Name == name {
				w.checks[i].Status, w.checks[i].Conclusion = status, conclusion
				return
			}
		}
		w.checks = append(w.checks, automerge.CheckRun{Name: name, Status: status, Conclusion: conclusion})
	}

	sc.Step(`^the repository "([^"]*)" with default branch "([^"]*)"$`, func(repo, branch string) {
		w.policy.Repo, w.policy.DefaultBranch = repo, branch
	})
	sc.Step(`^the allowed authors are "([^"]*)"$`, func(list string) {
		w.policy.Authors = automerge.ParseAuthors(list)
	})
	sc.Step(`^an open pull request #(\d+) by "([^"]*)" from "([^"]*)" into "([^"]*)" at commit "([^"]*)"$`,
		func(n int, author, headRepo, base, sha string) {
			yes := true
			w.pr = automerge.PullRequest{Number: n, State: "open", Author: author, HeadRepo: headRepo, BaseRef: base, HeadSHA: sha, Mergeable: &yes}
		})
	sc.Step(`^the CI run for commit "([^"]*)" concluded "([^"]*)" on a "([^"]*)" event$`, func(sha, concl, event string) {
		w.run = automerge.Run{HeadSHA: sha, Conclusion: concl, Event: event}
	})
	sc.Step(`^every check run on the commit succeeded$`, func() {
		w.checks = []automerge.CheckRun{
			{Name: "go", Status: "completed", Conclusion: "success"},
			{Name: "web", Status: "completed", Conclusion: "success"},
		}
	})
	sc.Step(`^the CI run concluded "([^"]*)"$`, func(c string) { w.run.Conclusion = c })
	sc.Step(`^the CI run was triggered by a "([^"]*)" event$`, func(e string) { w.run.Event = e })
	sc.Step(`^the pull request is a draft$`, func() { w.pr.Draft = true })
	sc.Step(`^the pull request is closed$`, func() { w.pr.State = "closed" })
	sc.Step(`^the pull request comes from the fork "([^"]*)"$`, func(r string) { w.pr.HeadRepo = r })
	sc.Step(`^the pull request is authored by "([^"]*)"$`, func(a string) { w.pr.Author = a })
	sc.Step(`^the pull request targets "([^"]*)"$`, func(b string) { w.pr.BaseRef = b })
	sc.Step(`^the pull request has the label "([^"]*)"$`, func(l string) { w.pr.Labels = append(w.pr.Labels, l) })
	sc.Step(`^a newer commit "([^"]*)" was pushed to the pull request$`, func(sha string) { w.pr.HeadSHA = sha })
	sc.Step(`^the pull request has merge conflicts$`, func() { no := false; w.pr.Mergeable = &no })
	sc.Step(`^GitHub has not computed mergeability yet$`, func() { w.pr.Mergeable = nil })
	sc.Step(`^the check run "([^"]*)" concluded "([^"]*)"$`, func(n, c string) { setCheck(n, "completed", c) })
	sc.Step(`^the check run "([^"]*)" is still "([^"]*)"$`, func(n, s string) { setCheck(n, s, "") })
	sc.Step(`^there are no check runs on the commit$`, func() { w.checks = nil })
	sc.Step(`^the check run "([^"]*)" is reported "([^"]*)" with conclusion "([^"]*)" and (a|no) completion time$`,
		func(name, status, conclusion, completion string) {
			setCheck(name, status, conclusion)
			at := ""
			if completion == "a" {
				at = "2026-11-23T06:59:40Z"
			}
			for i := range w.checks {
				if w.checks[i].Name == name {
					w.checks[i].CompletedAt = at
				}
			}
		})

	sc.Step(`^the pull request is up to date with "([^"]*)"$`, func(string) { w.pr.BehindBy = 0 })
	sc.Step(`^the pull request is (\d+) commits behind "([^"]*)"$`, func(n int, _ string) { w.pr.BehindBy = n })
	sc.Step(`^the pull request branch was updated to commit "([^"]*)" containing "([^"]*)"$`, func(sha, _ string) {
		w.pr.HeadSHA, w.run.HeadSHA, w.pr.BehindBy = sha, sha, 0
	})
	sc.Step(`^GitHub cannot compare the pull request with "([^"]*)"$`, func(string) { w.compareFails = true })
	sc.Step(`^GitHub refuses to dispatch workflows$`, func() { w.dispatchFails = true })
	sc.Step(`^the merge bot runs against GitHub$`, w.runAgainstFakeGitHub)
	sc.Step(`^the bot reports an error$`, func() error {
		if w.runErr == nil {
			return fmt.Errorf("expected an error from the bot")
		}
		return nil
	})
	sc.Step(`^the CI workflow was dispatched on "([^"]*)"$`, func(ref string) error {
		if len(w.dispatches) != 1 || w.dispatches[0] != "ci.yml@"+ref {
			return fmt.Errorf("dispatches = %v, want [ci.yml@%s]", w.dispatches, ref)
		}
		return nil
	})
	sc.Step(`^no workflow was dispatched$`, func() error {
		if len(w.dispatches) != 0 {
			return fmt.Errorf("unexpected dispatches %v", w.dispatches)
		}
		return nil
	})

	sc.Step(`^the merge workflow "([^"]*)"$`, func(path string) error {
		b, err := os.ReadFile(filepath.Join("..", "..", filepath.FromSlash(path)))
		if err != nil {
			return err
		}
		c, found := automerge.WorkflowConcurrency(b)
		if !found {
			return fmt.Errorf("%s has no top-level concurrency block", path)
		}
		w.concurrency = c
		return nil
	})
	sc.Step(`^its concurrency group is the same for every pull request$`, func() error {
		if c := w.concurrency; c.Group == "" || !(automerge.Concurrency{Group: c.Group, CancelInProgress: "false"}).SerializedAcrossPRs() {
			return fmt.Errorf("concurrency group %q depends on the triggering run", c.Group)
		}
		return nil
	})
	sc.Step(`^it never cancels a merge decision in progress$`, func() error {
		if w.concurrency.CancelInProgress != "false" {
			return fmt.Errorf("cancel-in-progress is %q, want false", w.concurrency.CancelInProgress)
		}
		return nil
	})

	sc.Step(`^the merge bot decides$`, func() {
		w.decision = automerge.Decide(w.policy, w.run, w.pr, w.checks)
	})
	sc.Step(`^the pull request is merged$`, func() error {
		if !w.decision.Merge {
			return fmt.Errorf("expected a merge, got skip: %s (error: %w)", w.decision.Reason, w.runErr)
		}
		if w.ranRunner && w.mergeCalls != 1 {
			return fmt.Errorf("expected one merge call, got %d", w.mergeCalls)
		}
		return nil
	})
	sc.Step(`^the pull request is not merged$`, func() error {
		if w.decision.Merge || w.mergeCalls != 0 {
			return fmt.Errorf("expected a skip, got merge")
		}
		return nil
	})
	sc.Step(`^the merge is pinned to commit "([^"]*)"$`, func(sha string) error {
		if w.decision.SHA != sha {
			return fmt.Errorf("pinned to %q, want %q", w.decision.SHA, sha)
		}
		return nil
	})
	sc.Step(`^the reason mentions "([^"]*)"$`, func(s string) error {
		if !strings.Contains(w.decision.Reason, s) {
			return fmt.Errorf("reason %q does not mention %q", w.decision.Reason, s)
		}
		return nil
	})
}

// runAgainstFakeGitHub runs the real Runner against an in-process fake of the GitHub
// endpoints it calls, built from the scenario's pull request and check runs.
func (w *mergeWorld) runAgainstFakeGitHub() error {
	w.ranRunner = true
	repo, pr := w.policy.Repo, w.pr
	labels := []map[string]string{}
	for _, l := range pr.Labels {
		labels = append(labels, map[string]string{"name": l})
	}
	checks := []map[string]string{}
	for _, c := range w.checks {
		checks = append(checks, map[string]string{"name": c.Name, "status": c.Status, "conclusion": c.Conclusion, "completed_at": c.CompletedAt})
	}
	srv := httptest.NewServer(http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
		w.mu.Lock()
		defer w.mu.Unlock()
		rw.Header().Set("Content-Type", "application/json")
		p := r.URL.Path
		switch {
		case r.Method == http.MethodGet && p == fmt.Sprintf("/repos/%s/pulls/%d", repo, pr.Number):
			_ = json.NewEncoder(rw).Encode(map[string]any{
				"number": pr.Number, "state": pr.State, "draft": pr.Draft, "mergeable": pr.Mergeable,
				"user":   map[string]any{"login": pr.Author},
				"head":   map[string]any{"sha": pr.HeadSHA, "repo": map[string]any{"full_name": pr.HeadRepo}},
				"base":   map[string]any{"ref": pr.BaseRef},
				"labels": labels,
			})
		case r.Method == http.MethodGet && p == fmt.Sprintf("/repos/%s/compare/%s...%s", repo, w.policy.DefaultBranch, pr.HeadSHA):
			if w.compareFails {
				rw.WriteHeader(http.StatusInternalServerError)
				_, _ = io.WriteString(rw, `{"message":"Server Error"}`)
				return
			}
			_ = json.NewEncoder(rw).Encode(map[string]any{"status": "ahead", "behind_by": pr.BehindBy, "ahead_by": 1})
		case r.Method == http.MethodGet && p == fmt.Sprintf("/repos/%s/commits/%s/check-runs", repo, pr.HeadSHA):
			_ = json.NewEncoder(rw).Encode(map[string]any{"total_count": len(checks), "check_runs": checks})
		case r.Method == http.MethodPut && p == fmt.Sprintf("/repos/%s/pulls/%d/merge", repo, pr.Number):
			w.mergeCalls++
			_ = json.NewEncoder(rw).Encode(map[string]any{"merged": true, "message": "merged"})
		case r.Method == http.MethodPost && strings.HasPrefix(p, fmt.Sprintf("/repos/%s/actions/workflows/", repo)):
			if w.dispatchFails {
				rw.WriteHeader(http.StatusForbidden)
				_, _ = io.WriteString(rw, `{"message":"Resource not accessible by integration"}`)
				return
			}
			var body struct {
				Ref string `json:"ref"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			wf := strings.TrimSuffix(strings.TrimPrefix(p, fmt.Sprintf("/repos/%s/actions/workflows/", repo)), "/dispatches")
			w.dispatches = append(w.dispatches, wf+"@"+body.Ref)
			rw.WriteHeader(http.StatusNoContent)
		default:
			rw.WriteHeader(http.StatusNotFound)
			_, _ = io.WriteString(rw, `{"message":"Not Found"}`)
		}
	}))
	defer srv.Close()

	var ev automerge.Event
	ev.WorkflowRun.Conclusion, ev.WorkflowRun.Event, ev.WorkflowRun.HeadSHA = w.run.Conclusion, w.run.Event, w.run.HeadSHA
	ev.WorkflowRun.PullRequests = append(ev.WorkflowRun.PullRequests, struct {
		Number int `json:"number"`
	}{pr.Number})
	r := &automerge.Runner{
		API: srv.URL, HTTP: srv.Client(), Token: "test-token",
		Log:              slog.New(slog.DiscardHandler),
		Policy:           w.policy,
		DispatchWorkflow: "ci.yml",
	}
	out, err := r.Run(context.Background(), ev)
	w.runErr = err
	w.decision = automerge.Decision{}
	if len(out) == 1 {
		w.decision = out[0].Decision
	}
	return nil
}
