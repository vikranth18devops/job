# AWS Cloud-Ready Deployment Blueprint for HireSphere (ECS Fargate / RDS / ElastiCache / S3)
terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

variable "region" { default = "ap-south-1" } # Mumbai
variable "environment" { default = "production" }
variable "db_name" { default = "hiresphere" }

provider "aws" {
  region = var.region
}

resource "aws_s3_bucket" "uploads" {
  bucket = "hiresphere-uploads-${var.environment}"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "uploads_enc" {
  bucket = aws_s3_bucket.uploads.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}

output "uploads_bucket" {
  value = aws_s3_bucket.uploads.bucket
}
