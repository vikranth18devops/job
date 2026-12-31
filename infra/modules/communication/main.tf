resource "azurerm_communication_service" "this" {
  name                = "acs-${var.name_prefix}-${var.suffix}"
  resource_group_name = var.resource_group_name
  data_location       = var.data_location
  tags                = var.tags
}

resource "azurerm_email_communication_service" "email" {
  name                = "ecs-${var.name_prefix}-${var.suffix}"
  resource_group_name = var.resource_group_name
  data_location       = var.data_location
  tags                = var.tags
}
