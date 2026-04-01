package com.example.gatewayservice.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Info;

@OpenAPIDefinition(
        info = @Info(
                title = "Gateway Service API",
                version = "1.0",
                description = "API Gateway routes (Swagger will show gateway endpoints)"
        )
)
public class OpenApiConfig {
}

