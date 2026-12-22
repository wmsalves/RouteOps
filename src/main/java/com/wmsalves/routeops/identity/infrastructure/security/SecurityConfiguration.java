package com.wmsalves.routeops.identity.infrastructure.security;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import jakarta.servlet.DispatcherType;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;

@Configuration
@EnableConfigurationProperties(SecurityProperties.class)
class SecurityConfiguration {

    private static final String[] ALL_ROLES = {"ADMIN", "OPERATOR", "DRIVER"};
    private static final String[] BACK_OFFICE_ROLES = {"ADMIN", "OPERATOR"};

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, ProblemDetailsSecurityHandler problemHandler)
            throws Exception {
        return http
                // Os dados só saem com o token no cabeçalho, que o navegador nunca envia sozinho. O cookie de renovação
                // é SameSite=Strict e só chega em /api/v1/auth.
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(requests -> requests
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/login", "/api/v1/auth/refresh",
                                "/api/v1/auth/logout").permitAll()
                        // Fora do perfil demo só a consulta existe, e ela responde que não é uma demonstração.
                        .requestMatchers("/api/v1/demo", "/api/v1/demo/sessions", "/api/v1/demo/tracking").permitAll()
                        // O código do link é a credencial.
                        .requestMatchers(HttpMethod.GET, "/api/v1/tracking/*").permitAll()
                        .requestMatchers("/actuator/health/**", "/actuator/info").permitAll()
                        .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**").permitAll()
                        .requestMatchers("/api/v1/users/me/**").authenticated()
                        .requestMatchers("/api/v1/users/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/v1/deliveries/**").hasAnyRole(ALL_ROLES)
                        .requestMatchers(HttpMethod.PATCH, "/api/v1/deliveries/*/status").hasAnyRole(ALL_ROLES)
                        .requestMatchers(HttpMethod.POST, "/api/v1/deliveries/*/deliver",
                                "/api/v1/deliveries/*/fail").hasAnyRole(ALL_ROLES)
                        .requestMatchers("/api/v1/deliveries/**").hasAnyRole(BACK_OFFICE_ROLES)
                        .requestMatchers("/api/v1/dashboard", "/api/v1/addresses").hasAnyRole(BACK_OFFICE_ROLES)
                        .requestMatchers("/api/v1/drivers/**", "/api/v1/vehicles/**").hasAnyRole(BACK_OFFICE_ROLES)
                        .requestMatchers(HttpMethod.GET, "/api/v1/route-plans/**").hasAnyRole(ALL_ROLES)
                        .requestMatchers(HttpMethod.POST, "/api/v1/route-plans/*/start",
                                "/api/v1/route-plans/*/complete").hasAnyRole(ALL_ROLES)
                        .requestMatchers("/api/v1/route-plans/**").hasAnyRole(BACK_OFFICE_ROLES)
                        .requestMatchers("/api/**", "/actuator/**").authenticated()
                        // O console é público; os dados que ele mostra vêm da API, protegida acima.
                        .requestMatchers(HttpMethod.GET, "/", "/index.html", "/assets/**", "/{screen:[a-z]+}", "/rastreio/*").permitAll()
                        .anyRequest().authenticated())
                .oauth2ResourceServer(resourceServer -> resourceServer
                        .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
                        .authenticationEntryPoint(problemHandler)
                        .accessDeniedHandler(problemHandler))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint(problemHandler)
                        .accessDeniedHandler(problemHandler))
                .build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    JwtEncoder jwtEncoder(SecurityProperties properties) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(signingKey(properties)));
    }

    @Bean
    JwtDecoder jwtDecoder(SecurityProperties properties) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(signingKey(properties))
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(properties.jwt().issuer()));
        return decoder;
    }

    private static SecretKey signingKey(SecurityProperties properties) {
        return new SecretKeySpec(properties.jwt().secret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    private static JwtAuthenticationConverter jwtAuthenticationConverter() {
        JwtGrantedAuthoritiesConverter authorities = new JwtGrantedAuthoritiesConverter();
        authorities.setAuthoritiesClaimName(JwtTokenIssuer.ROLE_CLAIM);
        authorities.setAuthorityPrefix("ROLE_");
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(authorities);
        return converter;
    }
}
