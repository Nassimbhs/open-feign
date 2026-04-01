package com.example.userservice.feign;

import feign.RequestInterceptor;
import feign.RequestTemplate;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.Cookie;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.Arrays;
import java.util.stream.Collectors;

/**
 * Copies incoming request cookies to outgoing Feign requests.
 * This allows downstream services to use the caller's JWT HttpOnly cookies.
 */
@Component
public class CookieForwardingInterceptor implements RequestInterceptor {

    @Override
    public void apply(RequestTemplate template) {
        ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
        if (attrs == null) {
            return;
        }

        HttpServletRequest request = attrs.getRequest();
        if (request == null || request.getCookies() == null) {
            return;
        }

        String cookieHeader = Arrays.stream(request.getCookies())
                .filter(c -> c.getName() != null)
                .map(c -> c.getName() + "=" + c.getValue())
                .collect(Collectors.joining("; "));

        if (!cookieHeader.isBlank()) {
            template.header("Cookie", cookieHeader);
        }
    }
}

