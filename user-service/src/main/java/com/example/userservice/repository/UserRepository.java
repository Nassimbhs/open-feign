package com.example.userservice.repository;

import com.example.userservice.entity.UserEntity;
import com.example.userservice.projection.UserProjection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<UserEntity, Long> {
    List<UserProjection> findAllProjectedBy();

    Optional<UserEntity> findByEmail(String email);
}
