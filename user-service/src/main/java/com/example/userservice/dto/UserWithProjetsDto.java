package com.example.userservice.dto;

import lombok.Getter;
import lombok.Setter;
import java.util.List;

@Getter
@Setter
public class UserWithProjetsDto {
    private Long id;
    private String firstName;
    private String lastName;
    private String email;
    private List<ProjetSummaryDto> projets;
}
