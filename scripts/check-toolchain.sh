#!/usr/bin/env bash
# NFR-MAINT-007: mise.toml, go.mod, package.json, the Dockerfile and CI agree on toolchain
# versions, and Node is on an LTS (even) major. The Dockerfile may run ahead (Dependabot
# bumps it), never behind. Exits non-zero listing every mismatch.
set -euo pipefail
cd "$(dirname "$0")/.."

tool() { sed -nE "s/^$1[[:space:]]*=[[:space:]]*\"([^\"]+)\".*/\1/p" mise.toml; }
fail=0
check() { # name want got
  if [[ "$2" != "$3" ]]; then echo "toolchain mismatch: $1: mise.toml=$2 other=$3"; fail=1; fi
}

go_mise=$(tool go)
node_mise=$(tool node)
pnpm_mise=$(tool pnpm)
lint_mise=$(tool golangci-lint)

check "go (go.mod)" "$go_mise" "$(sed -nE 's/^go ([0-9.]+)$/\1/p' go.mod)"
# The image may build with a newer Go than go.mod (Dependabot bumps it on its own), never older.
docker_go=$(sed -nE 's/^FROM golang:([0-9]+\.[0-9]+)-alpine.*/\1/p' deploy/Dockerfile)
if [[ "$(printf '%s\n%s\n' "${go_mise%.*}" "$docker_go" | sort -V | head -n1)" != "${go_mise%.*}" ]]; then
  echo "toolchain mismatch: Dockerfile golang:${docker_go} is older than go ${go_mise}"; fail=1
fi
check "pnpm (package.json)" "$pnpm_mise" "$(sed -nE 's/.*"packageManager": "pnpm@([^"]+)".*/\1/p' package.json)"
check "pnpm (Dockerfile)" "$pnpm_mise" "$(sed -nE 's/^RUN npm install -g (--ignore-scripts )?pnpm@([0-9][^[:space:]]*)$/\2/p' deploy/Dockerfile)"
docker_node=$(sed -nE 's/^FROM node:([0-9]+)-alpine.*/\1/p' deploy/Dockerfile)
if (( docker_node % 2 != 0 || docker_node < ${node_mise%%.*} )); then
  echo "toolchain mismatch: Dockerfile node:${docker_node} must be an LTS (even) major >= ${node_mise%%.*}"; fail=1
fi
while read -r v; do check "node major (ci.yml)" "${node_mise%%.*}" "$v"; done \
  < <(sed -nE 's/^[[:space:]]*node-version: ([0-9]+)$/\1/p' .github/workflows/ci.yml)
# NFR-SEC-015 AC7: CI builds golangci-lint with `go install …/golangci-lint@vX.Y.Z`.
check "golangci-lint (ci.yml)" "v$lint_mise" "$(sed -nE 's#.*github\.com/golangci/golangci-lint/v2/cmd/golangci-lint@(v[0-9][0-9.]*).*#\1#p' .github/workflows/ci.yml | head -n1)"

# NFR-SEC-015 AC6: govulncheck scans the go.mod toolchain (no silent toolchain switch) and
# prints the Go version it scanned.
while IFS= read -r l; do
  [[ "$l" =~ GOTOOLCHAIN=local[[:space:]]+go[[:space:]]+run[[:space:]]+golang\.org/x/vuln/cmd/govulncheck@ ]] ||
    { echo "toolchain mismatch: govulncheck must run with GOTOOLCHAIN=local: ${l#"${l%%[![:space:]]*}"}"; fail=1; }
  [[ "$l" =~ [[:space:]]-show[[:space:]]+([a-z,]*,)?version ]] ||
    { echo "toolchain mismatch: govulncheck must print the scanned Go version (-show version): ${l#"${l%%[![:space:]]*}"}"; fail=1; }
done < <(grep -hE 'govulncheck@' .github/workflows/*.yml | grep -vE '^[[:space:]]*#')

# NFR-MAINT-008 AC3: one TypeScript and one typescript-eslint across the workspaces, and
# TypeScript majors held back in Dependabot until typescript-eslint supports them (B-085).
pkgpin() { sed -nE "s#^[[:space:]]*\"$1\": \"([^\"]+)\".*#\\1#p" "$2" | head -n1; }
ts_web=$(pkgpin typescript web/package.json)
for dep in typescript typescript-eslint; do
  want=$(pkgpin "$dep" web/package.json)
  got=$(pkgpin "$dep" e2e/package.json)
  if [[ -z "$want" || "$want" != "$got" ]]; then
    echo "toolchain mismatch: $dep (e2e/package.json): web/package.json=${want:-none} e2e/package.json=${got:-none}"; fail=1
  fi
done
if ! awk '
  /dependency-name:[[:space:]]*"?typescript"?[[:space:]]*$/ { ts = 1; next }
  ts && /dependency-name:/ { ts = 0 }
  ts && /update-types:.*version-update:semver-major/ { found = 1 }
  END { exit !found }' .github/dependabot.yml; then
  echo "toolchain mismatch: .github/dependabot.yml must ignore typescript semver-major until typescript-eslint supports it (B-104)"; fail=1
fi

# NFR-MAINT-008 AC5: @ui-sdk/react peers on the matching @ui-sdk/core; one exact version
# for both, updated in one Dependabot group.
uisdk_core=$(pkgpin '@ui-sdk/core' web/package.json)
uisdk_react=$(pkgpin '@ui-sdk/react' web/package.json)
if [[ -z "$uisdk_core" || "$uisdk_core" != "$uisdk_react" ]]; then
  echo "toolchain mismatch: @ui-sdk/core (web/package.json)=${uisdk_core:-none} differs from @ui-sdk/react=${uisdk_react:-none}"; fail=1
fi
if ! awk '
  /^[[:space:]]+ui-sdk:[[:space:]]*$/ { g = 1; next }
  g && /^[[:space:]]+[a-z-]+:[[:space:]]*$/ && !/patterns:/ { g = 0 }
  g && /-[[:space:]]*"@ui-sdk\/\*"/ { found = 1 }
  END { exit !found }' .github/dependabot.yml; then
  echo "toolchain mismatch: .github/dependabot.yml must group @ui-sdk/* in one PR (ui-sdk group)"; fail=1
fi
# Dependabot ranks a group with dependency-type above the pattern-only ui-sdk group, so the
# typed npm groups must exclude @ui-sdk/* or the packages leave the ui-sdk group (#48, #49).
# Group bounds follow indentation, and the exclusion may be a flow list
# (exclude-patterns: ["@ui-sdk/*"]) or a block list (- "@ui-sdk/*" lines under the key).
for grp in web-dev web-prod; do
  if ! awk -v grp="$grp" '
    function indent(l) { match(l, /^[[:space:]]*/); return RLENGTH }
    /^[[:space:]]*(#.*)?$/ { next }
    {
      ind = indent($0)
      if (g && ind <= gind) { g = 0 }
      if (k && (ind < kind || (ind == kind && $0 !~ /^[[:space:]]*-/))) { k = 0 }
    }
    $0 ~ "^[[:space:]]+" grp ":[[:space:]]*(#.*)?$" { g = 1; gind = ind; next }
    g && /^[[:space:]]+exclude-patterns:/ {
      # Compare whole list elements of the value, never text in a trailing comment.
      v = $0; sub(/^[[:space:]]+exclude-patterns:[[:space:]]*/, "", v)
      if (v ~ /^\[/ && (e = index(v, "]")) > 0) {
        n = split(substr(v, 2, e - 2), items, ",")
        for (i = 1; i <= n; i++) {
          x = items[i]; gsub(/^[[:space:]]+|[[:space:]]+$/, "", x); gsub(/^["\047]|["\047]$/, "", x)
          if (x == "@ui-sdk/*") { found = 1 }
        }
      } else if (v ~ /^(#.*)?$/) { k = 1; kind = ind }
      next
    }
    g && k && /^[[:space:]]*-[[:space:]]*["\047]?@ui-sdk\/\*["\047]?[[:space:]]*(#.*)?$/ { found = 1 }
    END { exit !found }' .github/dependabot.yml; then
    echo "toolchain mismatch: .github/dependabot.yml group ${grp} must exclude @ui-sdk/* (exclude-patterns) so the ui-sdk group applies"; fail=1
  fi
done

if (( ${node_mise%%.*} % 2 != 0 )); then echo "node ${node_mise} is not an LTS (even) major"; fail=1; fi
if (( fail == 0 )); then echo "toolchain pins consistent: go ${go_mise}, node ${node_mise}, pnpm ${pnpm_mise}, golangci-lint ${lint_mise}, typescript ${ts_web} (majors held for typescript-eslint), ui-sdk ${uisdk_react}"; fi
exit "$fail"
