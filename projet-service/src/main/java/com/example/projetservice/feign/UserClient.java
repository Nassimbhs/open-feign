package com.example.projetservice.feign;

import com.example.projetservice.dto.UserSummaryDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@FeignClient(name = "user-service", configuration = AuthHeaderForwardingInterceptor.class)
public interface UserClient {

    @GetMapping("/api/users/{id}")
    UserSummaryDto getUserById(@PathVariable("id") Long id);
}
