# HireSphere — Beginner's Guide to Deploying on Azure AKS

This guide walks you through deploying **HireSphere** (1 FastAPI backend + 4 React/Vite portals + PostgreSQL + Blob Storage + Key Vault + Email) onto **Azure Kubernetes Service (AKS)** using the Terraform modules in [`infra/`](file:///Users/aarvik/Documents/Hireus/infra/).

Every command includes an **example output** so you know what "success" looks like.

---

## 0. Architecture at a Glance (Plain English)

| Folder / Resource | What It Does |
| --- | --- |
| **Resource Group (`rg-hiresphere-prod`)** | A folder in Azure that holds all your project's cloud resources. |
| **ACR (`acrhiresphereprodxxxxx`)** | Your private Docker image library (stores backend + 4 portal images). |
| **AKS (`aks-hiresphere-prod`)** | Your managed Kubernetes cluster that runs & auto-scales your containers. |
| **PostgreSQL Flexible Server** | Your production database (replaces local SQLite `hiresphere_dev.db`). |
| **Blob Storage** | Cloud hard drive for uploaded logos, resumes, offers & BGV docs. |
| **Key Vault** | Digital safe that stores `database-url`, `jwt-secret`, storage & email keys. |
| **Communication Services (Email)** | Sends welcome, password-reset, and broadcast emails. |
| **Log Analytics + App Insights** | Dashboards for logs, errors, and performance monitoring. |

---

## 1. Prerequisites

Install these 4 tools on your laptop (macOS with Homebrew):

```bash
brew install azure-cli terraform kubernetes-cli
# Also install Docker Desktop and make sure it is running
```

Verify versions:

```bash
az --version | head -n 1
terraform version | head -n 1
kubectl version --client
docker --version
```

**Example output:**
```text
azure-cli                         2.65.0
Terraform v1.9.8
Client Version: v1.31.2
Docker version 27.3.1, build ce12230
```

You also need an active **Azure Account** (free trial gives \$200 credits at https://azure.microsoft.com/free).

---

## 2. Login to Azure & Select Your Subscription

```bash
az login
```

**Example output:**
```json
[
  {
    "cloudName": "AzureCloud",
    "id": "11111111-2222-3333-4444-555555555555",
    "isDefault": true,
    "name": "Azure for Students / Pay-As-You-Go",
    "state": "Enabled"
  }
]
```

Confirm which subscription is active:

```bash
az account show --output table
```

**Example output:**
```text
EnvironmentName    HomeTenantId                          IsDefault    Name             State
-----------------  ------------------------------------  -----------  ---------------  -------
AzureCloud         aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee  True         Pay-As-You-Go    Enabled
```

---

## 3. Provision Azure Infrastructure with Terraform

Go into the `infra/` folder and create your variables file:

```bash
cd infra
cp terraform.tfvars.example terraform.tfvars
```

### 3.1 Initialize Terraform
Downloads the Azure (`azurerm`) and `random` providers:

```bash
terraform init
```

**Example output:**
```text
Initializing the backend...
Initializing modules...
- aks in modules/aks
- communication in modules/communication
- database in modules/database
- key_vault in modules/key_vault
- monitoring in modules/monitoring
- registry in modules/registry
- storage in modules/storage

Terraform has been successfully initialized!
```

### 3.2 Validate & Preview Changes

```bash
terraform validate
terraform plan
```

**Example output:**
```text
Success! The configuration is valid.

Plan: 18 to add, 0 to change, 0 to destroy.
```

### 3.3 Create Everything in Azure
*(Takes ~8–12 minutes mostly for AKS & PostgreSQL.)*

```bash
terraform apply
```
Type `yes` when prompted.

**Example output:**
```text
Apply complete! Resources: 18 added, 0 changed, 0 destroyed.

Outputs:

acr_login_server = "acrhiresphereprodab12c.azurecr.io"
aks_cluster_name = "aks-hiresphere-prod"
aks_kubeconfig_command = "az aks get-credentials --resource-group rg-hiresphere-prod --name aks-hiresphere-prod"
key_vault_uri = "https://kv-hiresphere-prod-ab12c.vault.azure.net/"
postgres_fqdn = "psql-hiresphere-prod-ab12c.postgres.database.azure.com"
resource_group_name = "rg-hiresphere-prod"
storage_account_name = "sthiresphereprodab12c"
storage_containers = [
  "documents",
  "logos",
  "offers",
  "resumes",
]
```

Save those values — you will use them in the next steps!

---

## 4. Build & Push Docker Images to Azure Container Registry (ACR)

Replace `acrhiresphereprodab12c` with your actual ACR name from `terraform output acr_login_server`.

```bash
cd ..   # back to repo root (/Users/aarvik/Documents/Hireus)

# Log Docker into your private Azure registry
az acr login --name acrhiresphereprodab12c
```

**Example output:**
```text
Login Succeeded
```

Build and push the **FastAPI Backend** image:

```bash
docker build -f infra/docker/backend.Dockerfile -t acrhiresphereprodab12c.azurecr.io/hiresphere-backend:latest backend
docker push acrhiresphereprodab12c.azurecr.io/hiresphere-backend:latest
```

**Example output:**
```text
latest: digest: sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08 size: 2210
```

Verify the image is stored in ACR:

```bash
az acr repository list --name acrhiresphereprodab12c --output table
```

**Example output:**
```text
Result
------------------
hiresphere-backend
```

*(Repeat the `docker build` / `docker push` pattern for each of the 4 frontend portals using `infra/docker/frontend.Dockerfile`.)*

---

## 5. Connect `kubectl` to Your AKS Cluster

Copy the `aks_kubeconfig_command` from `terraform output`:

```bash
az aks get-credentials --resource-group rg-hiresphere-prod --name aks-hiresphere-prod
kubectl get nodes
```

**Example output:**
```text
Merged "aks-hiresphere-prod" as current context in /Users/you/.kube/config

NAME                                STATUS   ROLES    AGE   VERSION
aks-system-12345678-vmss000000      Ready    agent    2m    v1.30.4
```

`STATUS = Ready` means your cluster is healthy and ready to run HireSphere!

---

## 6. Create Kubernetes Secrets & Deploy HireSphere

First, create the `hiresphere` namespace and copy the database & JWT secrets from Azure Key Vault into Kubernetes:

```bash
kubectl create namespace hiresphere

DB_URL=$(az keyvault secret show --vault-name kv-hiresphere-prod-ab12c --name database-url --query value -o tsv)
JWT_KEY=$(az keyvault secret show --vault-name kv-hiresphere-prod-ab12c --name jwt-secret --query value -o tsv)

kubectl create secret generic hiresphere-secrets \
  --namespace hiresphere \
  --from-literal=DATABASE_URL="$DB_URL" \
  --from-literal=JWT_SECRET_KEY="$JWT_KEY"
```

**Example output:**
```text
namespace/hiresphere created
secret/hiresphere-secrets created
```

Update the image URL inside [`infra/kubernetes/hiresphere-stack.yaml`](file:///Users/aarvik/Documents/Hireus/infra/kubernetes/hiresphere-stack.yaml#L33) from:
```yaml
image: ghcr.io/your-org/hiresphere-backend:latest
```
to your ACR image:
```yaml
image: acrhiresphereprodab12c.azurecr.io/hiresphere-backend:latest
```

Then deploy the stack:

```bash
kubectl apply -f infra/kubernetes/hiresphere-stack.yaml
kubectl get pods -n hiresphere
```

**Example output:**
```text
namespace/hiresphere unchanged
configmap/hiresphere-config created
deployment.apps/hiresphere-backend created
service/hiresphere-backend created

NAME                                  READY   STATUS    RESTARTS   AGE
hiresphere-backend-6d9f4c8b7d-2x9kp   1/1     Running   0          45s
hiresphere-backend-6d9f4c8b7d-k4m8r   1/1     Running   0          45s
```

Check backend logs anytime:

```bash
kubectl logs -n hiresphere -l app=hiresphere-backend --tail=30
```

**Example output:**
```text
INFO:     Started server process [1]
INFO:     Application startup complete.
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
```

---

## 7. Expose Your App Publicly with `ingress-nginx` + HTTPS

Install the Nginx Ingress Controller so Azure automatically gives you a public IP:

```bash
kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/controller-v1.11.2/deploy/static/provider/cloud/deploy.yaml
kubectl get svc -n ingress-nginx ingress-nginx-controller
```

**Example output:**
```text
NAME                       TYPE           CLUSTER-IP    EXTERNAL-IP      PORT(S)
ingress-nginx-controller   LoadBalancer   10.21.44.12   20.219.123.45    80:31234/TCP,443:32456/TCP
```

Point your **Namecheap Advanced DNS** A-records for **`huntdevops.online`** to that `EXTERNAL-IP` (e.g., `20.219.123.45`).

In Namecheap → **Domain List** → **Manage** next to `huntdevops.online` → **Advanced DNS** → add these records:

| Type | Host | Value | Routes To |
| --- | --- | --- | --- |
| `A Record` | `@` | `<EXTERNAL-IP>` | Candidate Portal (`https://huntdevops.online`) |
| `A Record` | `jobs` | `<EXTERNAL-IP>` | Candidate Portal (`https://jobs.huntdevops.online`) |
| `A Record` | `ats` | `<EXTERNAL-IP>` | Employer ATS Portal (`https://ats.huntdevops.online/c/<slug>`) |
| `A Record` | `hrms` | `<EXTERNAL-IP>` | Employee HRMS Portal (`https://hrms.huntdevops.online/c/<slug>`) |
| `A Record` | `admin` | `<EXTERNAL-IP>` | Master Admin Portal (`https://admin.huntdevops.online`) |
| `A Record` | `api` | `<EXTERNAL-IP>` | Backend FastAPI (`https://api.huntdevops.online/api/v1`) |

*(Set **TTL** to `Automatic` or `5 min`. DNS propagation usually takes 5–15 minutes.)*

Verify DNS propagation before issuing HTTPS certs:
```bash
nslookup api.huntdevops.online
nslookup ats.huntdevops.online
```

Then install `cert-manager` to automatically issue free Let's Encrypt HTTPS certificates for all `*.huntdevops.online` subdomains.

---

## 8. Automated CI/CD with GitHub Actions (Trivy → ACR → AKS)

Your repo already includes two ready-to-use workflows:
- **CI Pipeline:** [`.github/workflows/ci.yml`](file:///Users/aarvik/Documents/Hireus/.github/workflows/ci.yml) — Runs backend lint/SAST/tests, typechecks & builds all 4 portals, runs **Trivy filesystem scan** (backend & frontend), builds all 5 Docker images, runs **Trivy container image scan** on each image, and pushes `:<sha>` + `:latest` to **ACR**.
- **CD Pipeline:** [`.github/workflows/cd-aks.yml`](file:///Users/aarvik/Documents/Hireus/.github/workflows/cd-aks.yml) — Runs automatically after CI succeeds on `main` (or manually via `workflow_dispatch`), logs into AKS, applies `infra/kubernetes/hiresphere-stack.yaml`, updates deployment images, and checks rollout health.

### 8.1 Create an Azure Service Principal for GitHub Actions

```bash
az ad sp create-for-rbac \
  --name "hiresphere-github-cicd" \
  --role contributor \
  --scopes /subscriptions/<SUBSCRIPTION_ID>/resourceGroups/rg-hiresphere-prod \
  --sdk-auth
```

**Example output:**
```json
{
  "clientId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "clientSecret": "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "subscriptionId": "11111111-2222-3333-4444-555555555555",
  "tenantId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
}
```

### 8.2 Add GitHub Secret & Variables
Go to **GitHub Repo → Settings → Secrets and variables → Actions**:

**Secret (Actions → Secrets):**
| Name | Value |
| --- | --- |
| `AZURE_CREDENTIALS` | Paste the full JSON output from Step 8.1 |

**Variables (Actions → Variables):**
| Name | Example Value |
| --- | --- |
| `ACR_NAME` | `acrhiresphereprodab12c` |
| `ACR_LOGIN_SERVER` | `acrhiresphereprodab12c.azurecr.io` |
| `AKS_RESOURCE_GROUP` | `rg-hiresphere-prod` |
| `AKS_CLUSTER_NAME` | `aks-hiresphere-prod` |

### 8.3 Trigger CI/CD
Push any commit to `main` — GitHub Actions will automatically:
1. Run lint, tests, typecheck & frontend builds
2. Scan source code with **Trivy** (`backend/` & `frontend/`)
3. Build all 5 Docker images (`backend`, `candidate`, `employer`, `employee`, `admin`)
4. Scan every Docker image with **Trivy** (`CRITICAL,HIGH`)
5. Push images to **ACR**
6. Trigger **CD** to update & roll out the new images on **AKS**

*(Once initial scans are clean, change `exit-code: "0"` to `exit-code: "1"` in `ci.yml` to block images with `CRITICAL`/`HIGH` CVEs.)*

---

## 9. Useful Day-2 Commands

```bash
# Scale backend up/down
kubectl scale deployment hiresphere-backend -n hiresphere --replicas=3

# Roll out a new image after pushing to ACR
kubectl rollout restart deployment hiresphere-backend -n hiresphere

# Watch pod health live
kubectl get pods -n hiresphere -w
```

---

## 10. Cleanup / Stop Billing (When Testing Is Done)

Azure charges hourly while AKS & PostgreSQL are running. To delete **everything** created by Terraform:

```bash
cd infra
terraform destroy
```
Type `yes` when prompted.

**Example output:**
```text
Destroy complete! Resources: 18 destroyed.
```

---

## 11. Quick Troubleshooting

| Symptom | Fix |
| --- | --- |
| `ImagePullBackOff` on pod | Check the image name in `hiresphere-stack.yaml` matches `az acr repository list`. |
| `CrashLoopBackOff` on backend | Run `kubectl logs -n hiresphere <pod-name>` — usually a missing env var or wrong `DATABASE_URL`. |
| `EXTERNAL-IP` stays `<pending>` | Wait 2–3 minutes; check `kubectl describe svc -n ingress-nginx ingress-nginx-controller`. |
| DB connection refused | Ensure `psycopg2-binary` is installed in the backend Docker image and `sslmode=require` is present. |
| Want to keep costs low | Keep `aks_min_nodes = 1` and `postgres_sku_name = "B_Standard_B1ms"` in `infra/terraform.tfvars`. |
