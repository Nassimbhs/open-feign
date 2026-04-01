package com.example.projetservice.service;

import com.example.projetservice.dto.ProjetRequestDto;
import com.example.projetservice.dto.ProjetResponseDto;
import com.example.projetservice.dto.UserSummaryDto;
import com.example.projetservice.entity.ProjetEntity;
import com.example.projetservice.feign.UserClient;
import com.example.projetservice.iservice.IProjetService;
import com.example.projetservice.projection.ProjetProjection;
import com.example.projetservice.repository.ProjetRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class ProjetServiceImpl implements IProjetService {

    private final ProjetRepository projetRepository;
    private final UserClient userClient;

    public ProjetServiceImpl(ProjetRepository projetRepository, UserClient userClient) {
        this.projetRepository = projetRepository;
        this.userClient = userClient;
    }

    @Override
    public ProjetResponseDto create(ProjetRequestDto requestDto) {
        Long currentUserId = getCurrentUserId();
        if (!currentUserId.equals(requestDto.getUserId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot create for other user");
        }
        validateUserExists(requestDto.getUserId());
        ProjetEntity entity = new ProjetEntity();
        mapRequestToEntity(requestDto, entity);
        ProjetEntity saved = projetRepository.save(entity);
        return mapEntityToResponse(saved);
    }

    @Override
    public ProjetResponseDto getById(Long id) {
        ProjetEntity entity = findEntityById(id);
        checkOwnership(entity.getUserId());
        return mapEntityToResponse(entity);
    }

    @Override
    public List<ProjetProjection> getAllProjected() {
        return getByUserId(getCurrentUserId());
    }

    @Override
    public List<ProjetProjection> getByUserId(Long userId) {
        Long currentUserId = getCurrentUserId();
        if (!currentUserId.equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot access projects for other user");
        }
        return projetRepository.findAllProjectedByUserId(userId);
    }

    @Override
    public ProjetResponseDto update(Long id, ProjetRequestDto requestDto) {
        Long currentUserId = getCurrentUserId();
        if (!currentUserId.equals(requestDto.getUserId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot update for other user");
        }
        validateUserExists(requestDto.getUserId());
        ProjetEntity existing = findEntityById(id);
        checkOwnership(existing.getUserId());
        mapRequestToEntity(requestDto, existing);
        ProjetEntity updated = projetRepository.save(existing);
        return mapEntityToResponse(updated);
    }

    @Override
    public void delete(Long id) {
        ProjetEntity existing = findEntityById(id);
        checkOwnership(existing.getUserId());
        projetRepository.delete(existing);
    }

    @Override
    public void deleteByUserId(Long userId) {
        Long currentUserId = getCurrentUserId();
        if (!currentUserId.equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cannot delete projects for other user");
        }
        validateUserExists(userId);
        projetRepository.deleteByUserId(userId);
    }

    private ProjetEntity findEntityById(Long id) {
        return projetRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Projet not found: " + id));
    }

    private void mapRequestToEntity(ProjetRequestDto requestDto, ProjetEntity entity) {
        entity.setTitle(requestDto.getTitle());
        entity.setDescription(requestDto.getDescription());
        entity.setUserId(requestDto.getUserId());
    }

    private ProjetResponseDto mapEntityToResponse(ProjetEntity entity) {
        UserSummaryDto user = userClient.getUserById(entity.getUserId());
        ProjetResponseDto dto = new ProjetResponseDto();
        dto.setId(entity.getId());
        dto.setTitle(entity.getTitle());
        dto.setDescription(entity.getDescription());
        dto.setUserId(entity.getUserId());
        dto.setUser(user);
        return dto;
    }

    private void validateUserExists(Long userId) {
        try {
            userClient.getUserById(userId);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid userId: " + userId);
        }
    }

    private Long getCurrentUserId() {
        Object principal = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication()
                .getPrincipal();
        if (principal instanceof Long) {
            return (Long) principal;
        }
        return Long.valueOf(principal.toString());
    }

    private void checkOwnership(Long entityUserId) {
        Long currentUserId = getCurrentUserId();
        if (!currentUserId.equals(entityUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed");
        }
    }
}
