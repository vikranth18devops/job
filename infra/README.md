# HireSphere — Modular Azure AKS Terraform Infrastructure

Provisions the full **Azure Kubernetes Service (AKS)** stack for **HireSphere** (FastAPI backend + 4 React/Vite frontend portals running as containers inside AKS).

## Directory Structure

```text
terraform/
├── versions.tf
├── variables.tf
├── main.tf
├── outputs.tf
├── terraform.tfvars.example
├── README.md
└── modules/
    ├── monitoring/      # Log Analytics Workspace + Application Insights
    ├── registry/        # Azure Container Registry (ACR)
    ├── storage/         # Blob Storage Account + logos/resumes/documents/offers
    ├── database/        # PostgreSQL Flexible Server v16 + hiresphere DB
    ├── communication/   # Azure Communication Services + Email Service
    ├── aks/             # VNet + Subnet + AKS Cluster + AcrPull role binding
    └── key_vault/       # Key Vault + DB/JWT/Storage/Email secrets + AKS access
```

## Quick Start

```bash
# 1. Login to Azure
az login

# 2. Provision AKS & supporting services
cd terraform
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform validate
terraform plan
terraform apply

# 3. Connect kubectl
az aks get-credentials --resource-group rg-hiresphere-prod --name aks-hiresphere-prod
kubectl get nodes
```

## Push All 5 Images to ACR

```bash
az acr login --name <acr_name>
docker build -t <acr_login_server>/hiresphere-backend:latest ../backend
docker push <acr_login_server>/hiresphere-backend:latest
# Repeat for candidate-portal, employer-portal, employee-portal, admin-portal
```

## Notes

- **Secrets:** Stored in **Azure Key Vault** (`database-url`, `jwt-secret`, `storage-conn`, `acs-email-conn`, `appinsights-conn`). AKS kubelet identity has `Get`/`List` access.
- **Ingress:** Install `ingress-nginx` + `cert-manager` on AKS to route `api.*`, `jobs.*`, `ats.*`, `hrms.*`, and `admin.*` with HTTPS TLS certificates.
- Never commit `terraform.tfvars` or `*.tfstate` files.
