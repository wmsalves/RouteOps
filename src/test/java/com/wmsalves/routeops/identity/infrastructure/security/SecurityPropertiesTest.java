package com.wmsalves.routeops.identity.infrastructure.security;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

import static org.assertj.core.api.Assertions.assertThat;

class SecurityPropertiesTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(PropertiesConfiguration.class)
            .withPropertyValues(
                    "routeops.security.jwt.issuer=https://routeops.test",
                    "routeops.security.jwt.access-token-ttl=PT1H",
                    "routeops.security.admin.email=",
                    "routeops.security.admin.password=");

    @Test
    void shouldAcceptSecretWithAtLeast32Characters() {
        runner.withPropertyValues("routeops.security.jwt.secret=" + "x".repeat(32))
                .run(context -> assertThat(context).hasNotFailed());
    }

    @Test
    void shouldRefuseToStartWithoutSecret() {
        runner.withPropertyValues("routeops.security.jwt.secret=")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void shouldRefuseToStartWithShortSecret() {
        runner.withPropertyValues("routeops.security.jwt.secret=" + "x".repeat(31))
                .run(context -> assertThat(context).hasFailed());
    }

    @Configuration
    @EnableConfigurationProperties(SecurityProperties.class)
    static class PropertiesConfiguration {
    }
}
