output "acs_id" { value = azurerm_communication_service.this.id }
output "acs_primary_connection_string" {
  value     = azurerm_communication_service.this.primary_connection_string
  sensitive = true
}
output "email_service_id" { value = azurerm_email_communication_service.email.id }
