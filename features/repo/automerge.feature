Feature: Merge a pull request automatically once CI is green (NFR-MAINT-006)
  As the repository owner
  I want green, trusted pull requests to merge without a manual click
  So that reviewed automation and dependency updates do not pile up,
  while nothing untested or untrusted is ever merged.

  Background:
    Given the repository "yesoreyeram/dv" with default branch "main"
    And the allowed authors are "yesoreyeram,dependabot[bot]"
    And an open pull request #42 by "dependabot[bot]" from "yesoreyeram/dv" into "main" at commit "abc123"
    And the CI run for commit "abc123" concluded "success" on a "pull_request" event
    And every check run on the commit succeeded
    And the pull request is up to date with "main"

  Scenario: A green, trusted pull request is merged with its head commit pinned
    When the merge bot decides
    Then the pull request is merged
    And the merge is pinned to commit "abc123"

  Scenario Outline: A pull request that is not safe to merge is skipped with a reason
    Given <condition>
    When the merge bot decides
    Then the pull request is not merged
    And the reason mentions "<reason>"

    Examples:
      | condition                                                    | reason            |
      | the CI run concluded "failure"                               | CI concluded      |
      | the CI run was triggered by a "push" event                   | not a pull_request |
      | the pull request is a draft                                  | draft             |
      | the pull request is closed                                   | not open          |
      | the pull request comes from the fork "attacker/dv"           | fork              |
      | the pull request is authored by "mallory"                    | not allow-listed  |
      | the pull request targets "feat/parent"                       | default branch    |
      | the pull request has the label "hold"                        | label             |
      | the pull request has the label "do-not-merge"                | label             |
      | a newer commit "def456" was pushed to the pull request       | head moved        |
      | the pull request has merge conflicts                         | conflict          |
      | the check run "lint" concluded "failure"                     | check run         |
      | the check run "e2e" is still "in_progress"                   | check run         |
      | there are no check runs on the commit                        | no check runs     |
      | the pull request is 3 commits behind "main"                  | 3 commits behind  |

  Scenario: Neutral and skipped check runs do not block the merge
    Given the check run "optional" concluded "skipped"
    And the check run "advisory" concluded "neutral"
    When the merge bot decides
    Then the pull request is merged

  Scenario: Mergeability that GitHub has not computed yet does not block the merge
    Given GitHub has not computed mergeability yet
    When the merge bot decides
    Then the pull request is merged

  # NFR-MAINT-006 AC7: GitHub sometimes keeps a finished check run's status at
  # "in_progress" although it already has a conclusion and a completion time (#30).
  Scenario: A finished check run that GitHub still reports as in progress does not block the merge
    Given the check run "actionlint" is reported "in_progress" with conclusion "success" and a completion time
    When the merge bot decides
    Then the pull request is merged
    And the merge is pinned to commit "abc123"

  Scenario Outline: A stale or unfinished check run is judged safely
    Given the check run "actionlint" is reported "<status>" with conclusion "<conclusion>" and <completion>
    When the merge bot decides
    Then the pull request is not merged
    And the reason mentions "<reason>"

    Examples:
      | status      | conclusion | completion         | reason         |
      | in_progress | failure    | a completion time  | concluded      |
      | queued      | cancelled  | a completion time  | concluded      |
      | in_progress | success    | no completion time | is in_progress |
      | in_progress |            | a completion time  | is in_progress |
      | queued      |            | no completion time | is queued      |

  # NFR-MAINT-006 AC8: green alone is not enough when main moved after CI ran
  # (2026-12-07: three green Dependabot PRs merged into a broken pnpm-lock.yaml).
  Scenario: A green pull request whose branch is behind the default branch waits for an update
    Given the pull request is 1 commits behind "main"
    When the merge bot decides
    Then the pull request is not merged
    And the reason mentions "behind"
    And the reason mentions "update"

  Scenario: A pull request is merged once its branch contains the default branch again
    Given the pull request is 2 commits behind "main"
    And the pull request branch was updated to commit "abc123" containing "main"
    When the merge bot decides
    Then the pull request is merged
    And the merge is pinned to commit "abc123"

  Scenario: The merge bot refuses to decide when it cannot tell whether the branch is behind
    Given GitHub cannot compare the pull request with "main"
    When the merge bot runs against GitHub
    Then the pull request is not merged
    And the bot reports an error

  # NFR-MAINT-006 AC9: bot merges start no workflows, so the bot starts CI on main itself.
  Scenario: After a merge the bot starts CI on the default branch
    When the merge bot runs against GitHub
    Then the pull request is merged
    And the CI workflow was dispatched on "main"

  Scenario: A skipped pull request does not start CI on the default branch
    Given the pull request has the label "hold"
    When the merge bot runs against GitHub
    Then the pull request is not merged
    And no workflow was dispatched

  Scenario: A failed dispatch is reported after the merge
    Given GitHub refuses to dispatch workflows
    When the merge bot runs against GitHub
    Then the pull request is merged
    And the bot reports an error

  # NFR-MAINT-006 AC8: compare-then-merge is not atomic on GitHub, so two PRs that finish CI
  # together must not both pass the "not behind" check (Codex review on #44).
  Scenario: Merge decisions run one at a time for the whole repository
    Given the merge workflow ".github/workflows/automerge.yml"
    Then its concurrency group is the same for every pull request
    And it never cancels a merge decision in progress
