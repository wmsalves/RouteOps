package com.wmsalves.routeops.shared.infrastructure.web;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.time.Duration;

/** Serve o console, que a imagem coloca em static/. Sem ele, como no desenvolvimento, só a API responde. */
@Configuration
class ConsoleConfiguration implements WebMvcConfigurer {

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        // As telas, como /painel, só existem no navegador; recarregar uma delas precisa devolver o console.
        registry.addViewController("/{screen:[a-z]+}").setViewName("forward:/index.html");
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // O nome desses arquivos muda junto com o conteúdo, então o navegador nunca precisa conferi-los de novo.
        registry.addResourceHandler("/assets/**")
                .addResourceLocations("classpath:/static/assets/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
    }
}
