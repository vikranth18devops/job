# =============================================================================
# HireSphere — Modular Azure AKS Infrastructure (Terraform)
# Each Azure service lives under ./modules/<name> for clean reuse.
# =============================================================================

data "azurerm_client_config" "current" {}

resource "random_string" "suffix" {
  length  = 5
  upper   = false
  special = false
}

resource "random_password" "pg_admin" {
  length           = 24
  special          = true
  override_special = "!#%&*()-_=+[]{}<>:?"
}

resource "random_password" "jwt_secret" {
  length  = 48
  special = false
}

locals {
  name_prefix = "${var.project}-${var.environment}"
  safe_prefix = replace("${var.project}${var.environment}${random_string.suffix.result}", "-", "")
  tags        = merge(var.tags, { Environment = var.environment })
}

# ── Resource Group ────────────────────────────────────────────────────────────
resource "azurerm_resource_group" "main" {
  name     = "rg-${local.name_prefix}"
  location = var.location
  tags     = local.tags
}

# ── Module 1: Monitoring (Log Analytics + Application Insights) ───────────────
module "monitoring" {
  source              = "./modules/monitoring"
  name_prefix         = local.name_prefix
  suffix              = random_string.suffix.result
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  tags                = local.tags
}

# ── Module 2: Container Registry (ACR) ────────────────────────────────────────
module "registry" {
  source              = "./modules/registry"
  safe_prefix         = local.safe_prefix
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  tags                = local.tags
}

# ── Module 3: Blob Storage (Logos, Resumes, Offers, BGV Documents) ────────────
module "storage" {
  source              = "./modules/storage"
  safe_prefix         = local.safe_prefix
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  containers          = ["logos", "resumes", "documents", "offers"]
  tags                = local.tags
}

# ── Module 4: PostgreSQL Flexible Server ──────────────────────────────────────
module "database" {
  source              = "./modules/database"
  name_prefix         = local.name_prefix
  suffix              = random_string.suffix.result
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  admin_username      = var.postgres_admin_username
  admin_password      = random_password.pg_admin.result
  sku_name            = var.postgres_sku_name
  storage_mb          = var.postgres_storage_mb
  tags                = local.tags
}

# ── Module 5: Azure Communication Services (Email) ────────────────────────────
module "communication" {
  source              = "./modules/communication"
  name_prefix         = local.name_prefix
  suffix              = random_string.suffix.result
  resource_group_name = azurerm_resource_group.main.name
  tags                = local.tags
}

# ── Module 6: Azure Kubernetes Service (AKS + VNet + AcrPull) ─────────────────
module "aks" {
  source                     = "./modules/aks"
  name_prefix                = local.name_prefix
  location                   = azurerm_resource_group.main.location
  resource_group_name        = azurerm_resource_group.main.name
  log_analytics_workspace_id = module.monitoring.workspace_id
  acr_id                     = module.registry.id
  kubernetes_version         = var.kubernetes_version
  node_vm_size               = var.aks_node_vm_size
  min_node_count             = var.aks_min_nodes
  max_node_count             = var.aks_max_nodes
  tags                       = local.tags
}

# ── Module 7: Key Vault (Secrets + AKS Kubelet Access) ────────────────────────
module "key_vault" {
  source              = "./modules/key_vault"
  name_prefix         = local.name_prefix
  suffix              = random_string.suffix.result
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  tenant_id           = data.azurerm_client_config.current.tenant_id
  deployer_object_id  = data.azurerm_client_config.current.object_id
  reader_principal_id = module.aks.kubelet_object_id
  secrets = {
    "database-url"     = module.database.connection_url
    "jwt-secret"       = random_password.jwt_secret.result
    "storage-conn"     = module.storage.primary_connection_string
    "acs-email-conn"   = module.communication.acs_primary_connection_string
    "appinsights-conn" = module.monitoring.appinsights_connection_string
  }
  tags = local.tags
}
