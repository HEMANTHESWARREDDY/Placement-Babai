package com.findmyjob.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class OpenRouterService {

    private static final String OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

    @Value("${openrouter.api.key:}")
    private String openRouterApiKey;

    @Value("${openrouter.model:google/gemini-2.0-flash-001}")
    private String openRouterModel;

    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();

    public boolean isConfigured() {
        return openRouterApiKey != null && !openRouterApiKey.isBlank();
    }

    public String generateContent(String prompt) throws Exception {
        if (!isConfigured()) {
            throw new RuntimeException("OpenRouter API key not configured");
        }

        Map<String, Object> body = Map.of(
                "model", openRouterModel,
                "messages", List.of(Map.of("role", "user", "content", prompt))
        );

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(OPENROUTER_ENDPOINT))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + openRouterApiKey.trim())
                .header("HTTP-Referer", "https://placementbabai.online")
                .header("X-Title", "PlacementBabai")
                .timeout(Duration.ofSeconds(30))
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() != 200) {
            throw new RuntimeException("OpenRouter error " + response.statusCode() + ": " + response.body());
        }

        JsonNode root = mapper.readTree(response.body());
        JsonNode choices = root.path("choices");
        if (!choices.isArray() || choices.isEmpty()) {
            throw new RuntimeException("OpenRouter returned no choices: " + response.body());
        }
        String text = choices.get(0).path("message").path("content").asText().trim();
        if (text.startsWith("```")) {
            text = text.replaceAll("^```(?:json)?\\n?|\\n?```$", "");
        }
        return text.trim();
    }
}
