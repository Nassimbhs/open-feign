package com.example.userservice.controller;

import com.example.userservice.dto.request.UserRequestDto;
import com.example.userservice.dto.response.UserResponseDto;
import com.example.userservice.dto.ProjetCreateDto;
import com.example.userservice.dto.ProjetResponseDto;
import com.example.userservice.dto.UserWithProjetsDto;
import com.example.userservice.iservice.IUserService;
import com.example.userservice.projection.UserProjection;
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
@RequestMapping("/api/users")
public class UserController {

    private final IUserService userService;

    public UserController(IUserService userService) {
        this.userService = userService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponseDto create(@Valid @RequestBody UserRequestDto requestDto) {
        return userService.create(requestDto);
    }

    @GetMapping("/{id}")
    public UserResponseDto getById(@PathVariable Long id) {
        return userService.getById(id);
    }

    @GetMapping("/{id}/with-projets")
    public UserWithProjetsDto getUserWithProjets(@PathVariable Long id) {
        return userService.getUserWithProjets(id);
    }

    @GetMapping
    public List<UserProjection> getAll() {
        return userService.getAllProjected();
    }

    @PutMapping("/{id}")
    public UserResponseDto update(@PathVariable Long id, @Valid @RequestBody UserRequestDto requestDto) {
        return userService.update(id, requestDto);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        userService.delete(id);
    }

    @PostMapping("/{id}/projets")
    @ResponseStatus(HttpStatus.CREATED)
    public ProjetResponseDto createProjetForUser(@PathVariable("id") Long userId,
                                                    @Valid @RequestBody ProjetCreateDto createDto) {
        return userService.createProjetForUser(userId, createDto);
    }

    @DeleteMapping("/{id}/projets")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteProjetsByUserId(@PathVariable("id") Long userId) {
        userService.deleteProjetsByUserId(userId);
    }
}
