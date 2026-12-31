variable "name_prefix" { type = string }
variable "location" { type = string }
variable "resource_group_name" { type = string }
variable "log_analytics_workspace_id" { type = string }
variable "acr_id" { type = string }
variable "kubernetes_version" {
  type    = string
  default = null
}
variable "node_vm_size" {
  type    = string
  default = "Standard_D2s_v3"
}
variable "min_node_count" {
  type    = number
  default = 1
}
variable "max_node_count" {
  type    = number
  default = 5
}
variable "tags" {
  type    = map(string)
  default = {}
}
