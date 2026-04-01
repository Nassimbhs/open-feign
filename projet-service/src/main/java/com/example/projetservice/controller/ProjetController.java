package com.example.projetservice.controller;

import com.example.projetservice.dto.ProjetRequestDto;
import com.example.projetservice.dto.ProjetResponseDto;
import com.example.projetservice.iservice.IProjetService;
import com.example.projetservice.projection.ProjetProjection;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/projets")
public class ProjetController {

    private final IProjetService projetService;

    public ProjetController(IProjetService projetService) {
        this.projetService = projetService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ProjetResponseDto create(@Valid @RequestBody ProjetRequestDto requestDto) {
        return projetService.create(requestDto);
    }

    @GetMapping("/{id}")
    public ProjetResponseDto getById(@PathVariable Long id) {
        return projetService.getById(id);
    }

    @GetMapping
    public List<ProjetProjection> getAll() {
        return projetService.getAllProjected();
    }

    @GetMapping("/user/{userId}")
    public List<ProjetProjection> getByUserId(@PathVariable Long userId) {
        return projetService.getByUserId(userId);
    }

    @PutMapping("/{id}")
    public ProjetResponseDto update(@PathVariable Long id, @Valid @RequestBody ProjetRequestDto requestDto) {
        return projetService.update(id, requestDto);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        projetService.delete(id);
    }

    @DeleteMapping("/user/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteByUserId(@PathVariable Long userId) {
        projetService.deleteByUserId(userId);
    }
}
