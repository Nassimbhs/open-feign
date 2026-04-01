package com.example.userservice.service;

import com.example.userservice.dto.request.LoginRequestDto;
import com.example.userservice.dto.request.RegisterRequestDto;
import com.example.userservice.dto.response.AccessTokenResponseDto;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

public interface AuthService {

    void register(RegisterRequestDto requestDto);

    AccessTokenResponseDto login(LoginRequestDto requestDto, HttpServletResponse response);

    AccessTokenResponseDto refresh(HttpServletRequest request, HttpServletResponse response);

    void logout(HttpServletRequest request, HttpServletResponse response);
}

