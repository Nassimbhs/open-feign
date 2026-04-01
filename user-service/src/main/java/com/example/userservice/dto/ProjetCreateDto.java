package com.example.userservice.dto;

import lombok.Getter;
import lombok.Setter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Getter
@Setter
public class ProjetCreateDto {
    @NotBlank
    @Size(max = 120)
    private String title;

    @Size(max = 500)
    private String description;
}

