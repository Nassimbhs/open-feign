package com.example.userservice.feign;

import com.example.userservice.dto.ProjetSummaryDto;
import com.example.userservice.dto.ProjetCreateRequestDto;
import com.example.userservice.dto.ProjetResponseDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.List;

@FeignClient(name = "projet-service", configuration = AuthHeaderForwardingInterceptor.class)
public interface ProjetClient {

    @GetMapping("/api/projets/user/{userId}")
    List<ProjetSummaryDto> getProjetsByUserId(@PathVariable("userId") Long userId);

    @PostMapping("/api/projets")
    ProjetResponseDto createProjet(@RequestBody ProjetCreateRequestDto requestDto);

    @DeleteMapping("/api/projets/user/{userId}")
    void deleteByUserId(@PathVariable("userId") Long userId);
}
