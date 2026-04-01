package com.example.projetservice.dto;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ProjetResponseDto {
    private Long id;
    private String title;
    private String description;
    private Long userId;
    private UserSummaryDto user;
}
