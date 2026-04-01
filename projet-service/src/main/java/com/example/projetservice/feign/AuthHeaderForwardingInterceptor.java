package com.example.projetservice.feign;

import feign.RequestInterceptor;
import feign.RequestTemplate;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Forwards caller's Authorization header (Bearer access token) to downstream services.
 */
@Component
public class AuthHeaderForwardingInterceptor implements RequestInterceptor {

    @Override
    public void apply(RequestTemplate template) {
        var reqAttrs = RequestContextHolder.getRequestAttributes();
        if (!(reqAttrs instanceof ServletRequestAttributes attrs)) {
            return;
        }

        HttpServletRequest request = attrs.getRequest();
        if (request == null) {
            return;
        }

        String auth = request.getHeader("Authorization");
        if (auth != null && !auth.isBlank()) {
            template.header("Authorization", auth);
        }
    }
}

