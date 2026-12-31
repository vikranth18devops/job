output "resource_group_name" {
  description = "Azure Resource Group name"
  value       = azurerm_resource_group.main.name
}

output "aks_cluster_name" {
  description = "AKS cluster name"
  value       = module.aks.cluster_name
}

output "aks_kubeconfig_command" {
  description = "Run this command to configure kubectl for AKS"
  value       = "az aks get-credentials --resource-group ${azurerm_resource_group.main.name} --name ${module.aks.cluster_name}"
}

output "acr_login_server" {
  description = "Azure Container Registry login server (push backend + 4 portal images here)"
  value       = module.registry.login_server
}

output "postgres_fqdn" {
  description = "PostgreSQL Flexible Server FQDN"
  value       = module.database.fqdn
}

output "storage_account_name" {
  description = "Blob Storage account name"
  value       = module.storage.name
}

output "storage_containers" {
  description = "Private Blob containers created"
  value       = module.storage.containers
}

output "key_vault_uri" {
  description = "Azure Key Vault URI"
  value       = module.key_vault.vault_uri
}

output "appinsights_connection_string" {
  description = "Application Insights connection string"
  value       = module.monitoring.appinsights_connection_string
  sensitive   = true
}
