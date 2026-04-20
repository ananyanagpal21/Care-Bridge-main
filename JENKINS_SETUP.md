# Care Bridge — Jenkins Pipeline Setup Guide

## Files added / changed in this PR

| File | Purpose |
|---|---|
| `jenkins/Jenkinsfile` | Full 7-stage CI/CD pipeline |
| `backend/__tests__/auth.test.js` | Real Jest unit + integration tests |
| `backend/jest.config.js` | Jest config with coverage & lcov output |
| `sonar-project.properties` | SonarQube project config (project root) |

---

## One-time Jenkins setup

### 1. Install required Jenkins plugins
Go to **Manage Jenkins → Plugins → Available**:
- NodeJS Plugin
- SonarQube Scanner Plugin
- Docker Pipeline Plugin
- Credentials Binding Plugin

### 2. Configure NodeJS tool
**Manage Jenkins → Tools → NodeJS installations**
- Name: `nodejs`  (must match `tools { nodejs 'nodejs' }` in Jenkinsfile)
- Version: 20.x

### 3. Configure SonarQube server
**Manage Jenkins → System → SonarQube servers**
- Name: `SonarQube`  (must match `withSonarQubeEnv('SonarQube')`)
- Server URL: your SonarCloud URL e.g. `https://sonarcloud.io`
- Authentication token: add as Jenkins credential → paste your SonarCloud token

**Manage Jenkins → Tools → SonarQube Scanner**
- Name: `SonarQube Scanner`
- Install automatically ✓

### 4. Add secret credentials
**Manage Jenkins → Credentials → System → Global → Add Credential**

| ID | Type | Value |
|---|---|---|
| `mongo-uri` | Secret text | Your MongoDB Atlas connection string |
| `jwt-secret` | Secret text | A long random string (e.g. 64 hex chars) |
| `sonarqube-token` | Secret text | Your SonarQube/SonarCloud token |

### 5. Install Trivy on the Jenkins agent
```bash
# Ubuntu/Debian
sudo apt-get install wget apt-transport-https gnupg lsb-release -y
wget -qO - https://aquasecurity.github.io/trivy-repo/deb/public.key | sudo apt-key add -
echo "deb https://aquasecurity.github.io/trivy-repo/deb $(lsb_release -sc) main" | \
  sudo tee /etc/apt/sources.list.d/trivy.list
sudo apt-get update && sudo apt-get install trivy -y

# macOS
brew install trivy
```

### 6. Ensure Docker is available on the Jenkins agent
```bash
docker --version   # should print Docker version
# If running Jenkins as a service, add the jenkins user to the docker group:
sudo usermod -aG docker jenkins
sudo systemctl restart jenkins
```

### 7. Create the pipeline job
1. **New Item → Pipeline**
2. Name it `care-bridge`
3. Under **Pipeline**, choose **Pipeline script from SCM**
4. SCM: Git → paste your repo URL
5. Script Path: `jenkins/Jenkinsfile`
6. Save → **Build Now**

---

## What each stage does

### Build
- Runs `npm ci && npm run build` in `/frontend` → produces `dist/` bundle
- Archives the `dist/` folder as a Jenkins artefact
- Builds Docker image tagged `care-bridge-backend:v1.<BUILD_NUMBER>` and `latest`

### Test
- Runs `npm test` in `/backend` with Jest
- Generates `coverage/lcov.info` used by SonarQube in the next stage
- Pipeline **fails and stops** if any test fails (pass/fail gating)

### Code Quality
- ESLint on the frontend (`npm run lint`)
- SonarQube scanner on backend + frontend source
- SonarQube quality gate blocks the pipeline if thresholds are not met

### Security
- `npm audit` on backend deps → reports known CVEs
- Trivy scans the built Docker image for OS + package vulnerabilities (HIGH/CRITICAL)
- Reports are archived as Jenkins artefacts

### Deploy
- Stops any existing `care-bridge-staging` container
- Starts the new image on port 5001 (staging)
- Waits up to 30 s for Docker HEALTHCHECK to pass

### Release
- Tags the image as `release-v1.<BUILD_NUMBER>`
- Starts `care-bridge-prod` container on port 5000
- Creates and pushes a Git tag to mark the release in version control

### Monitoring
- HTTP probe on `/health` endpoint — expects 200 OK
- Captures last 50 log lines from the production container
- Captures `docker stats` (CPU %, memory) snapshot
- Probes `/metrics` endpoint (if `prom-client` is added later)
- All outputs archived as Jenkins artefacts

---

## Security findings (npm audit explanation)

The backend uses `express@4.19.2` which may flag a moderate-severity path traversal advisory
(CVE-2024-29041). This is **not exploitable** in Care Bridge because:
- No user-supplied paths are passed to `res.redirect()` without validation
- All routes are explicitly defined with fixed paths

**Mitigation**: Update to `express@4.21.x` or later to resolve the advisory.

`jsonwebtoken@9.0.2` is current and has no known high/critical CVEs as of April 2026.

