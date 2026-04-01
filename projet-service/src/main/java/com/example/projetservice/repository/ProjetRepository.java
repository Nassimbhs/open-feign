package com.example.projetservice.repository;

import com.example.projetservice.entity.ProjetEntity;
import com.example.projetservice.projection.ProjetProjection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProjetRepository extends JpaRepository<ProjetEntity, Long> {
    List<ProjetProjection> findAllProjectedBy();

    List<ProjetProjection> findAllProjectedByUserId(Long userId);

    void deleteByUserId(Long userId);
}
