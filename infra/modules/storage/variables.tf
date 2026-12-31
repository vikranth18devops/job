variable "safe_prefix" { type = string }
variable "location" { type = string }
variable "resource_group_name" { type = string }
variable "replication_type" {
  type    = string
  default = "LRS"
}
variable "containers" {
  type    = list(string)
  default = ["logos", "resumes", "documents", "offers"]
}
variable "tags" {
  type    = map(string)
  default = {}
}
