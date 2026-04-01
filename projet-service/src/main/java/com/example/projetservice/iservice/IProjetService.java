package com.example.projetservice.iservice;

import com.example.projetservice.dto.ProjetRequestDto;
import com.example.projetservice.dto.ProjetResponseDto;
import com.example.projetservice.projection.ProjetProjection;

import java.util.List;

public interface IProjetService {
    ProjetResponseDto create(ProjetRequestDto requestDto);

    ProjetResponseDto getById(Long id);

    List<ProjetProjection> getAllProjected();

    List<ProjetProjection> getByUserId(Long userId);

    ProjetResponseDto update(Long id, ProjetRequestDto requestDto);

    void delete(Long id);

    void deleteByUserId(Long userId);
}
