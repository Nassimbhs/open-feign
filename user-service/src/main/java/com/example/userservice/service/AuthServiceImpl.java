package com.example.userservice.service;

import com.example.userservice.dto.request.LoginRequestDto;
import com.example.userservice.dto.request.RegisterRequestDto;
import com.example.userservice.dto.response.AccessTokenResponseDto;
import com.example.userservice.entity.RefreshTokenEntity;
import com.example.userservice.entity.UserEntity;
import com.example.userservice.repository.RefreshTokenRepository;
import com.example.userservice.repository.UserRepository;
import com.example.userservice.security.JwtService;
import com.example.userservice.security.TokenHashUtil;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.ResponseCookie;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;

    private final long refreshTtlMs;
    private final String accessCookieName;
    private final String refreshCookieName;
    private final boolean cookieSecure;
    private final String cookieSameSite;
    private final String cookiePath;

    public AuthServiceImpl(
            UserRepository userRepository,
            RefreshTokenRepository refreshTokenRepository,
            JwtService jwtService,
            PasswordEncoder passwordEncoder,
            @Value("${jwt.refresh-token-ttl-ms}") long refreshTtlMs,
            @Value("${jwt.access-cookie-name}") String accessCookieName,
            @Value("${jwt.refresh-cookie-name}") String refreshCookieName,
            @Value("${jwt.cookie.secure}") boolean cookieSecure,
            @Value("${jwt.cookie.same-site}") String cookieSameSite,
            @Value("${jwt.cookie.path}") String cookiePath
    ) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.jwtService = jwtService;
        this.passwordEncoder = passwordEncoder;
        this.refreshTtlMs = refreshTtlMs;
        this.accessCookieName = accessCookieName;
        this.refreshCookieName = refreshCookieName;
        this.cookieSecure = cookieSecure;
        this.cookieSameSite = cookieSameSite;
        this.cookiePath = cookiePath;
    }

    @Override
    public void register(RegisterRequestDto requestDto) {
        if (userRepository.findByEmail(requestDto.getEmail()).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }

        UserEntity user = new UserEntity();
        user.setFirstName(requestDto.getFirstName());
        user.setLastName(requestDto.getLastName());
        user.setEmail(requestDto.getEmail());
        user.setPasswordHash(passwordEncoder.encode(requestDto.getPassword()));
        userRepository.save(user);
    }

    @Override
    public AccessTokenResponseDto login(LoginRequestDto requestDto, HttpServletResponse response) {
        UserEntity user = userRepository.findByEmail(requestDto.getEmail())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));

        if (user.getPasswordHash() == null || !passwordEncoder.matches(requestDto.getPassword(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }

        String rawRefreshToken = UUID.randomUUID().toString();
        String refreshTokenHash = TokenHashUtil.sha256Hex(rawRefreshToken);

        Instant now = Instant.now();
        RefreshTokenEntity refreshEntity = new RefreshTokenEntity();
        refreshEntity.setUserId(user.getId());
        refreshEntity.setTokenHash(refreshTokenHash);
        refreshEntity.setCreatedAt(now);
        refreshEntity.setExpiresAt(now.plusMillis(refreshTtlMs));
        refreshEntity.setRevoked(false);
        refreshTokenRepository.save(refreshEntity);

        String accessToken = jwtService.generateAccessToken(user.getId(), user.getEmail());

        addRefreshCookie(response, rawRefreshToken, refreshTtlMs);
        return new AccessTokenResponseDto(accessToken);
    }

    @Override
    public AccessTokenResponseDto refresh(HttpServletRequest request, HttpServletResponse response) {
        String rawRefreshToken = getCookieValue(request, refreshCookieName);
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing refresh token");
        }

        String refreshTokenHash = TokenHashUtil.sha256Hex(rawRefreshToken);
        RefreshTokenEntity refreshEntity = refreshTokenRepository.findByTokenHash(refreshTokenHash)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid refresh token"));

        if (refreshEntity.isRevoked()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Refresh token revoked");
        }

        if (refreshEntity.getExpiresAt() == null || refreshEntity.getExpiresAt().isBefore(Instant.now())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Refresh token expired");
        }

        // rotate refresh token
        refreshEntity.setRevoked(true);
        refreshEntity.setRevokedAt(Instant.now());
        refreshTokenRepository.save(refreshEntity);

        UserEntity user = userRepository.findById(refreshEntity.getUserId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));

        String newRawRefreshToken = UUID.randomUUID().toString();
        String newRefreshTokenHash = TokenHashUtil.sha256Hex(newRawRefreshToken);

        RefreshTokenEntity newRefreshEntity = new RefreshTokenEntity();
        newRefreshEntity.setUserId(user.getId());
        newRefreshEntity.setTokenHash(newRefreshTokenHash);
        newRefreshEntity.setCreatedAt(Instant.now());
        newRefreshEntity.setExpiresAt(Instant.now().plusMillis(refreshTtlMs));
        newRefreshEntity.setRevoked(false);
        refreshTokenRepository.save(newRefreshEntity);

        String newAccessToken = jwtService.generateAccessToken(user.getId(), user.getEmail());
        addRefreshCookie(response, newRawRefreshToken, refreshTtlMs);
        return new AccessTokenResponseDto(newAccessToken);
    }

    @Override
    public void logout(HttpServletRequest request, HttpServletResponse response) {
        String rawRefreshToken = getCookieValue(request, refreshCookieName);
        if (rawRefreshToken != null && !rawRefreshToken.isBlank()) {
            String refreshTokenHash = TokenHashUtil.sha256Hex(rawRefreshToken);
            Optional<RefreshTokenEntity> maybe = refreshTokenRepository.findByTokenHash(refreshTokenHash);
            if (maybe.isPresent()) {
                RefreshTokenEntity entity = maybe.get();
                entity.setRevoked(true);
                entity.setRevokedAt(Instant.now());
                refreshTokenRepository.save(entity);
            }
        }

        // Backward compatibility: clear both cookies in case older clients still had an access cookie.
        clearCookie(response, accessCookieName);
        clearCookie(response, refreshCookieName);
    }

    private void addRefreshCookie(HttpServletResponse response, String refreshToken, long ttlMs) {
        long ttlSeconds = Math.max(1, ttlMs / 1000);
        ResponseCookie cookie = ResponseCookie.from(refreshCookieName, refreshToken)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path(cookiePath)
                .maxAge(ttlSeconds)
                .build();
        response.addHeader("Set-Cookie", cookie.toString());
    }

    private void clearCookie(HttpServletResponse response, String cookieName) {
        ResponseCookie cookie = ResponseCookie.from(cookieName, "")
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path(cookiePath)
                .maxAge(0)
                .build();
        response.addHeader("Set-Cookie", cookie.toString());
    }

    private static String getCookieValue(HttpServletRequest request, String cookieName) {
        if (request.getCookies() == null) {
            return null;
        }
        for (Cookie cookie : request.getCookies()) {
            if (cookieName.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }
}

