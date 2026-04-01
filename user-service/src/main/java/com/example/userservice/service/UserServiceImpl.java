package com.example.userservice.service;

import com.example.userservice.dto.request.UserRequestDto;
import com.example.userservice.dto.response.UserResponseDto;
import com.example.userservice.dto.ProjetCreateDto;
import com.example.userservice.dto.ProjetCreateRequestDto;
import com.example.userservice.dto.ProjetResponseDto;
import com.example.userservice.dto.UserWithProjetsDto;
import com.example.userservice.entity.UserEntity;
import com.example.userservice.feign.ProjetClient;
import com.example.userservice.iservice.IUserService;
import com.example.userservice.projection.UserProjection;
import com.example.userservice.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class UserServiceImpl implements IUserService {

    private final UserRepository userRepository;
    private final ProjetClient projetClient;

    public UserServiceImpl(UserRepository userRepository, ProjetClient projetClient) {
        this.userRepository = userRepository;
        this.projetClient = projetClient;
    }

    @Override
    public UserResponseDto create(UserRequestDto requestDto) {
        UserEntity entity = new UserEntity();
        mapRequestToEntity(requestDto, entity);
        return mapEntityToResponse(userRepository.save(entity));
    }

    @Override
    public UserResponseDto getById(Long id) {
        return mapEntityToResponse(findEntityById(id));
    }

    @Override
    public UserWithProjetsDto getUserWithProjets(Long id) {
        UserEntity user = findEntityById(id);
        UserWithProjetsDto dto = new UserWithProjetsDto();
        dto.setId(user.getId());
        dto.setFirstName(user.getFirstName());
        dto.setLastName(user.getLastName());
        dto.setEmail(user.getEmail());
        dto.setProjets(projetClient.getProjetsByUserId(id));
        return dto;
    }

    @Override
    public List<UserProjection> getAllProjected() {
        return userRepository.findAllProjectedBy();
    }

    @Override
    public UserResponseDto update(Long id, UserRequestDto requestDto) {
        UserEntity existing = findEntityById(id);
        mapRequestToEntity(requestDto, existing);
        return mapEntityToResponse(userRepository.save(existing));
    }

    @Override
    public void delete(Long id) {
        UserEntity existing = findEntityById(id);
        userRepository.delete(existing);
    }

    @Override
    public ProjetResponseDto createProjetForUser(Long userId, ProjetCreateDto createDto) {
        // ensure user exists locally
        findEntityById(userId);

        ProjetCreateRequestDto requestDto = new ProjetCreateRequestDto();
        requestDto.setTitle(createDto.getTitle());
        requestDto.setDescription(createDto.getDescription());
        requestDto.setUserId(userId);
        return projetClient.createProjet(requestDto);
    }

    @Override
    public void deleteProjetsByUserId(Long userId) {
        // ensure user exists locally (optional business rule)
        findEntityById(userId);
        projetClient.deleteByUserId(userId);
    }

    private UserEntity findEntityById(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found: " + id));
    }

    private void mapRequestToEntity(UserRequestDto requestDto, UserEntity entity) {
        entity.setFirstName(requestDto.getFirstName());
        entity.setLastName(requestDto.getLastName());
        entity.setEmail(requestDto.getEmail());
    }

    private UserResponseDto mapEntityToResponse(UserEntity entity) {
        UserResponseDto dto = new UserResponseDto();
        dto.setId(entity.getId());
        dto.setFirstName(entity.getFirstName());
        dto.setLastName(entity.getLastName());
        dto.setEmail(entity.getEmail());
        return dto;
    }
}
