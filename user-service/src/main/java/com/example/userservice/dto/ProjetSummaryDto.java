package com.example.userservice.dto;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ProjetSummaryDto {
    private Long id;
    private String title;
    private String description;
    private Long userId;
}
