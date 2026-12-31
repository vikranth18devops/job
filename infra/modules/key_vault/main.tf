resource "azurerm_key_vault" "this" {
  name                       = substr("kv-${var.name_prefix}-${var.suffix}", 0, 24)
  location                   = var.location
  resource_group_name        = var.resource_group_name
  tenant_id                  = var.tenant_id
  sku_name                   = "standard"
  soft_delete_retention_days = 7
  purge_protection_enabled   = false
  tags                       = var.tags

  access_policy {
    tenant_id          = var.tenant_id
    object_id          = var.deployer_object_id
    secret_permissions = ["Get", "List", "Set", "Delete", "Purge"]
  }
}

resource "azurerm_key_vault_secret" "secrets" {
  for_each     = var.secrets
  name         = each.key
  value        = each.value
  key_vault_id = azurerm_key_vault.this.id
}

resource "azurerm_key_vault_access_policy" "reader" {
  count              = var.reader_principal_id != "" ? 1 : 0
  key_vault_id       = azurerm_key_vault.this.id
  tenant_id          = var.tenant_id
  object_id          = var.reader_principal_id
  secret_permissions = ["Get", "List"]
}
