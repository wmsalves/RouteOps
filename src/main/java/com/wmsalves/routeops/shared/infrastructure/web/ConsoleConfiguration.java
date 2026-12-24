package com.wmsalves.routeops.shared.infrastructure.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.web.servlet.error.ErrorViewResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.time.Duration;

/** Serve o console, que a imagem coloca em static/. Sem ele, como no desenvolvimento, só a API responde. */
@Configuration
class ConsoleConfiguration implements WebMvcConfigurer {

    private static final String TRACKING_PAGE = "/rastreio/{code}";

    /** O endereço da página dá acesso à entrega: não pode ir para um buscador nem para outro site. */
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                response.setHeader("X-Robots-Tag", "noindex, nofollow");
                response.setHeader("Referrer-Policy", "no-referrer");
                return true;
            }
        }).addPathPatterns(TRACKING_PAGE, "/api/v1/tracking/*");
    }

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        // As telas, como /painel, só existem no navegador; recarregar uma delas precisa devolver o console.
        registry.addViewController("/{screen:[a-z]+}").setViewName("forward:/index.html");
        registry.addViewController(TRACKING_PAGE).setViewName("forward:/index.html");
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // O nome desses arquivos muda junto com o conteúdo, então o navegador nunca precisa conferi-los de novo.
        registry.addResourceHandler("/assets/**")
                .addResourceLocations("classpath:/static/assets/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
    }

    /** Um link de rastreio corrompido continua recusado, mas com a página que explica isso a quem espera a entrega. */
    @Bean
    ErrorViewResolver corruptedTrackingLink() {
        return (request, status, model) -> status == HttpStatus.BAD_REQUEST
                && String.valueOf(model.get("path")).startsWith("/rastreio/")
                ? new ModelAndView("forward:/index.html") : null;
    }
}
