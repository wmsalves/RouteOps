package com.wmsalves.routeops.demo;

import com.wmsalves.routeops.identity.infrastructure.security.SecurityProperties;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class DemoEnvironmentTest {

    @Test
    void refusesToRunWithAnAdministrator() {
        SecurityProperties security = new SecurityProperties(
                new SecurityProperties.Jwt("x".repeat(32), "issuer", Duration.ofHours(1)),
                new SecurityProperties.Admin("admin@example.com", "correct-horse-battery"));

        assertThatThrownBy(() -> new DemoEnvironment(null, null, security, null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ADMIN_EMAIL");
    }
}
