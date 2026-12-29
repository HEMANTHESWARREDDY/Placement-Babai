package com.findmyjob.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Web MVC configuration. CORS is centrally enforced by SecurityConfig.corsConfigurationSource().
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {
}
