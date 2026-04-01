package com.example.projetservice.dto;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UserSummaryDto {
    private Long id;
    private String firstName;
    private String lastName;
    private String email;
}
