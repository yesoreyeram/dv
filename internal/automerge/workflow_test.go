package automerge

import (
	"os"
	"testing"
)

func TestWorkflowConcurrency(t *testing.T) {
	tests := []struct {
		name, yaml string
		found, ok  bool
	}{
		{"repo-wide", "on: x\nconcurrency:\n  group: automerge-${{ github.repository }}\n  cancel-in-progress: false\njobs: {}\n", true, true},
		{"quoted, comment", "concurrency:\n  group: \"automerge\" # one at a time\n  cancel-in-progress: 'false'\n", true, true},
		{"per sha", "concurrency:\n  group: automerge-${{ github.event.workflow_run.head_sha }}\n  cancel-in-progress: false\n", true, false},
		{"per ref", "concurrency:\n  group: m-${{ github.ref }}\n  cancel-in-progress: false\n", true, false},
		{"cancels", "concurrency:\n  group: automerge\n  cancel-in-progress: true\n", true, false},
		{"cancel unset", "concurrency:\n  group: automerge\n", true, false},
		{"bare string", "concurrency: automerge\n", true, false},
		{"job-level only", "jobs:\n  a:\n    concurrency:\n      group: x\n      cancel-in-progress: false\n", false, false},
		{"none", "on: push\n", false, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c, found := WorkflowConcurrency([]byte(tt.yaml))
			if found != tt.found || c.SerializedAcrossPRs() != tt.ok {
				t.Fatalf("found=%v serialized=%v (%+v), want %v %v", found, c.SerializedAcrossPRs(), c, tt.found, tt.ok)
			}
		})
	}
}

// The repository's own merge workflow must decide one pull request at a time.
func TestWorkflowSerializesMerges(t *testing.T) {
	b, err := os.ReadFile("../../.github/workflows/automerge.yml")
	if err != nil {
		t.Fatal(err)
	}
	if c, found := WorkflowConcurrency(b); !found || !c.SerializedAcrossPRs() {
		t.Fatalf("automerge.yml concurrency %+v (found=%v) is not one repository-wide, non-cancelling group", c, found)
	}
}
