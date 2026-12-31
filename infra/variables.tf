variable "project" {
  description = "Project slug used in resource naming"
  type        = string
  default     = "hiresphere"
}

variable "environment" {
  description = "Deployment environment (dev | staging | prod)"
  type        = string
  default     = "prod"
}

variable "location" {
  description = "Primary Azure region"
  type        = string
  default     = "Central India"
}

variable "kubernetes_version" {
  description = "Optional AKS Kubernetes version (null = latest default in region)"
  type        = string
  default     = null
}

variable "aks_node_vm_size" {
  description = "VM size for AKS default node pool"
  type        = string
  default     = "Standard_D2s_v3"
}

variable "aks_min_nodes" {
  description = "Minimum AKS node count for autoscaling"
  type        = number
  default     = 1
}

variable "aks_max_nodes" {
  description = "Maximum AKS node count for autoscaling"
  type        = number
  default     = 5
}

variable "postgres_admin_username" {
  description = "PostgreSQL administrator username"
  type        = string
  default     = "hsadmin"
}

variable "postgres_sku_name" {
  description = "PostgreSQL Flexible Server SKU (e.g. B_Standard_B1ms for MVP, GP_Standard_D2s_v3 for Prod)"
  type        = string
  default     = "B_Standard_B1ms"
}

variable "postgres_storage_mb" {
  description = "PostgreSQL storage size in MB"
  type        = number
  default     = 32768
}

variable "tags" {
  description = "Common tags applied to all Azure resources"
  type        = map(string)
  default = {
    Project     = "HireSphere"
    ManagedBy   = "Terraform"
    Environment = "prod"
  }
}
