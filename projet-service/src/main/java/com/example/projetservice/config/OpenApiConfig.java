package com.example.projetservice.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Info;

@OpenAPIDefinition(
        info = @Info(
                title = "Projet Service API",
                version = "1.0",
                description = "CRUD for projets + endpoint by user (/api/projets/user/{userId})"
        )
)
public class OpenApiConfig {
}

