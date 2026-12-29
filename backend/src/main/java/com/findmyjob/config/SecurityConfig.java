package com.findmyjob.config;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Autowired
    private JwtAuthFilter jwtAuthFilter;

    @Autowired
    private RateLimitFilter rateLimitFilter;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(csrf -> csrf.disable())
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/chat").permitAll()
                        // Admin Auth
                        .requestMatchers("/api/auth/login", "/api/auth/validate").permitAll()
                        .requestMatchers("/api/auth/**").hasRole("ADMIN")
                        // Jobs
                        .requestMatchers(HttpMethod.GET, "/api/jobs/deleted", "/api/jobs/gemini-status").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/jobs/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/jobs/*/ats-check", "/api/jobs/general-ats-check").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/jobs/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/jobs/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/jobs/**").hasRole("ADMIN")
                        // Free Sessions
                        .requestMatchers(HttpMethod.GET, "/api/sessions/deleted").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/sessions/my-attended").hasRole("USER")
                        .requestMatchers(HttpMethod.GET, "/api/sessions/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/sessions/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/sessions/**").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/sessions/**").hasRole("ADMIN")
                        // Bookings
                        .requestMatchers(HttpMethod.POST, "/api/bookings/create").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/bookings/mentor/*/slots").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/bookings/my").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/bookings/mentor/*").hasAnyRole("ADMIN", "MENTOR")
                        .requestMatchers(HttpMethod.PUT, "/api/bookings/*/status").hasAnyRole("ADMIN", "MENTOR")
                        .requestMatchers(HttpMethod.DELETE, "/api/bookings/*").hasAnyRole("ADMIN", "MENTOR")
                        .requestMatchers("/api/bookings/all").hasRole("ADMIN")
                        // Admin Mentors
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        // Mentors
                        .requestMatchers(HttpMethod.GET, "/api/mentors", "/api/mentors/check-username", "/api/mentors/check-email", "/api/mentors/verify-email").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/mentors/apply", "/api/mentors/login", "/api/mentors/send-register-otp", "/api/mentors/verify-register-otp", "/api/mentors/forgot-password", "/api/mentors/verify-code", "/api/mentors/reset-password").permitAll()
                        .requestMatchers("/api/mentors/me").hasRole("MENTOR")
                        // Users
                        .requestMatchers(HttpMethod.GET, "/api/users/check-username", "/api/users/check-email", "/api/users/leaderboard").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/users/register", "/api/users/login", "/api/users/send-register-otp", "/api/users/verify-register-otp", "/api/users/verify-otp", "/api/users/resend-otp", "/api/users/forgot-password", "/api/users/verify-reset-otp", "/api/users/reset-password").permitAll()
                        .requestMatchers("/api/users/me", "/api/users/practice-xp").hasRole("USER")
                        // Analytics
                        .requestMatchers(HttpMethod.POST, "/api/analytics/view/**", "/api/analytics/apply/**", "/api/analytics/join/**", "/api/analytics/search").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/analytics/applies/grouped", "/api/analytics/job/*").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/analytics/my-applied-jobs").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/analytics/website", "/api/analytics/historical", "/api/analytics/searches/top").hasRole("ADMIN")
                        // Questions & PracticeHub
                        .requestMatchers(HttpMethod.POST, "/api/questions/seed").hasRole("ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/questions/record-search").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/questions/**").permitAll()
                        // Default deny
                        .anyRequest().authenticated())
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .headers(headers -> headers
                        .frameOptions(frame -> frame.deny())
                        .contentTypeOptions(Customizer.withDefaults())
                        .referrerPolicy(referrer -> referrer.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'self'; frame-ancestors 'none'")))
                .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOriginPatterns(Arrays.asList(
                "http://localhost:*",
                "https://*.vercel.app",
                "https://main.d1smp3vpptz385.amplifyapp.com",
                "https://placementbabai.online",
                "https://www.placementbabai.online"
        ));
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(Arrays.asList("Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"));
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
