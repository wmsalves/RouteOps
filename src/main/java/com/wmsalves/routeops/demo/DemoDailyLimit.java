package com.wmsalves.routeops.demo;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Limita quanto os visitantes criam por dia, para ninguém encher um banco gratuito. Conta as linhas em vez das
 * chamadas: nada é apagado antes de os dados serem refeitos, e reiniciar a aplicação não zera a conta.
 */
@Component
@Profile("demo")
class DemoDailyLimit implements WebMvcConfigurer {

    static final int MAX_DELIVERIES = 300;
    static final int MAX_ROUTE_PLANS = 100;
    static final int MAX_VEHICLES = 50;

    private final JdbcTemplate jdbc;

    DemoDailyLimit(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(limit("deliveries", MAX_DELIVERIES))
                .addPathPatterns("/api/v1/deliveries", "/api/v1/deliveries/*/reschedule");
        registry.addInterceptor(limit("route_plans", MAX_ROUTE_PLANS)).addPathPatterns("/api/v1/route-plans");
        registry.addInterceptor(limit("vehicles", MAX_VEHICLES)).addPathPatterns("/api/v1/vehicles");
    }

    private HandlerInterceptor limit(String table, int maximum) {
        return new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if (HttpMethod.POST.matches(request.getMethod())
                        && jdbc.queryForObject("SELECT COUNT(*) FROM " + table, Long.class) >= maximum) {
                    throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                            "The demonstration reached its limit for today; the data is rebuilt tomorrow");
                }
                return true;
            }
        };
    }
}
