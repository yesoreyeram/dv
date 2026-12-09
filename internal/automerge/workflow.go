package automerge

import (
	"bufio"
	"bytes"
	"strings"
)

// Concurrency is the top-level `concurrency:` block of a workflow file.
type Concurrency struct {
	Group            string
	CancelInProgress string // "true", "false" or an expression; empty when absent
}

// WorkflowConcurrency reads the top-level `concurrency:` block of a workflow, in block
// form (`group:` / `cancel-in-progress:` on indented lines) or as a bare string.
func WorkflowConcurrency(data []byte) (Concurrency, bool) {
	var c Concurrency
	found, in := false, false
	sc := bufio.NewScanner(bytes.NewReader(data))
	for sc.Scan() {
		line := sc.Text()
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		top := line[0] != ' ' && line[0] != '\t'
		if top {
			in = false
			if v, ok := strings.CutPrefix(line, "concurrency:"); ok {
				found = true
				if v = unquote(v); v != "" {
					c.Group = v
				} else {
					in = true
				}
			}
			continue
		}
		if !in {
			continue
		}
		if v, ok := strings.CutPrefix(trimmed, "group:"); ok {
			c.Group = unquote(v)
		} else if v, ok := strings.CutPrefix(trimmed, "cancel-in-progress:"); ok {
			c.CancelInProgress = unquote(v)
		}
	}
	return c, found
}

func unquote(v string) string {
	if i := strings.Index(v, " #"); i >= 0 {
		v = v[:i]
	}
	return strings.Trim(strings.TrimSpace(v), `"'`)
}

// SerializedAcrossPRs reports whether every run of the merge workflow shares one
// concurrency group that never cancels a run in progress (NFR-MAINT-006 AC8): a group
// keyed by anything from the triggering run (head SHA, branch, PR number) would let two
// pull requests pass the "not behind" check at the same time.
func (c Concurrency) SerializedAcrossPRs() bool {
	if c.Group == "" || c.CancelInProgress != "false" {
		return false
	}
	return !strings.Contains(c.Group, "github.event") && !strings.Contains(c.Group, "github.run") &&
		!strings.Contains(c.Group, "github.sha") && !strings.Contains(c.Group, "github.ref") &&
		!strings.Contains(c.Group, "github.head_ref")
}
