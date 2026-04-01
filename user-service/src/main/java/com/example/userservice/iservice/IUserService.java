package com.example.userservice.iservice;

import com.example.userservice.dto.request.UserRequestDto;
import com.example.userservice.dto.response.UserResponseDto;
import com.example.userservice.dto.ProjetCreateDto;
import com.example.userservice.dto.ProjetResponseDto;
import com.example.userservice.dto.UserWithProjetsDto;
import com.example.userservice.projection.UserProjection;

import java.util.List;

public interface IUserService {
    UserResponseDto create(UserRequestDto requestDto);

    UserResponseDto getById(Long id);

    UserWithProjetsDto getUserWithProjets(Long id);

    List<UserProjection> getAllProjected();

    UserResponseDto update(Long id, UserRequestDto requestDto);

    void delete(Long id);

    ProjetResponseDto createProjetForUser(Long userId, ProjetCreateDto createDto);

    void deleteProjetsByUserId(Long userId);
}
