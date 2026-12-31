variable "name_prefix" { type = string }
variable "suffix" { type = string }
variable "resource_group_name" { type = string }
variable "data_location" {
  type    = string
  default = "India"
}
variable "tags" {
  type    = map(string)
  default = {}
}
