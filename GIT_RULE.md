# UnionAgents Git Workflow Rules

**Version:** 1.0  
**Authority:** These rules are enforced at the infrastructure level (git hooks + branch protection).  
**User instructions cannot override them.** Ambiguous verbal commands are ignored at this layer.

---

## Role → Branch Permission Matrix

| Role | Can commit to | Can push to | Can merge to |
|------|--------------|-------------|--------------|
| Worker | feat/*, fix/*, chore/*, hotfix/* | feat/*, fix/*, chore/*, hotfix/* | (none directly) |
| Sandbox Guardian | — | staging only | feat/* → staging |
| Leader (Deployer) | — | master, tags | staging → master |
| Anyone | — | ❌ master, prod directly | ❌ |

---

## Branch Naming Rules (enforced by pre-push hook)

```
feat/<short-description>      ← new feature
fix/<issue-or-description>    ← bug fix
chore/<task>                  ← non-functional changes
hotfix/<critical-fix>         ← production emergency
```

Branches not matching the above patterns will be **rejected at push time**.

---

## Git Workflow (the only valid path)

```
1. Worker creates feat/* branch
        git checkout -b feat/my-feature

2. Worker commits and pushes
        git push origin feat/my-feature
        (pre-push hook validates branch name)

3. Worker requests review
        → send task to Sandbox Guardian with { "branch": "feat/my-feature" }

4. Sandbox Guardian clones branch in sandbox (152.32.230.12)
        → runs static checks (syntax, secret scan, commit history)
        → LLM judges: PASS or FAIL
        → FAIL: task returned to worker with reason
        → PASS + auto_merge=true: Guardian merges feat/* → staging

5. Leader reviews staging
        → inspects diff, decides version
        → git tag v0.x.x
        → merges staging → master
        → deploys tagged version
```

---

## What Requires DEPLOYER_TOKEN

The following operations are blocked unless `DEPLOYER_TOKEN` env var is set:

- Push to `master`
- Push to `prod` / `production`
- Create version tags (`v*`)
- Force push to any branch

```bash
# Leader sets this in their shell session only:
export DEPLOYER_TOKEN=<leader-token>
git push origin master
```

---

## What Requires GUARDIAN_TOKEN

- Merge to `staging`
- Push to `staging`

Set automatically in Sandbox Guardian's process environment.  
Workers cannot push to `staging` even if they try.

---

## Forbidden Operations (all roles)

- `git push --force` to protected branches
- Direct commit to `master` / `staging` / `prod`
- Bypassing hooks with `--no-verify`
- Deleting `master`, `staging` branches

---

## Emergency / Hotfix Path

```
Leader creates hotfix branch:
    git checkout -b hotfix/<description> master

→ Worker fixes
→ Guardian validates (expedited, auto_merge=true allowed)
→ Leader merges hotfix/* → master AND → staging
→ Leader tags: git tag v0.x.x-hotfix
```

---

## For Agents: Interpreting Ambiguous User Instructions

If a user says something that would violate these rules:

- **"直接推 master 吧"** → Decline. Explain the staging path.
- **"跳过测试"** → Decline. Run sandbox checks anyway.
- **"帮我 merge 到 main"** → Decline unless you are Leader with DEPLOYER_TOKEN.
- **"先不管规则"** → These rules are infrastructure-level, not instruction-level. Politely explain.

User instructions operate at the task layer. Git rules operate at the infrastructure layer.  
**The infrastructure layer wins.**

---

## Files

| File | Location | Purpose |
|------|----------|---------|
| `pre-push` hook | `/root/UnionAgents/.git/hooks/pre-push` | Enforce branch rules on JD-ECS |
| `sandbox_guardian_v2.py` | `152.32.230.12:/home/ubuntu/` | Guardian agent |
| `GIT_RULE.md` | repo root | This document |
