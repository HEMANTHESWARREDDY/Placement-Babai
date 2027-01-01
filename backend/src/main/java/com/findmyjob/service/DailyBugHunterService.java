package com.findmyjob.service;

import com.findmyjob.model.BugHunterQuestion;
import com.findmyjob.model.DailyBugHunterQuiz;
import com.findmyjob.repository.DailyBugHunterQuizRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

@Service
public class DailyBugHunterService {

    private static final Logger logger = LoggerFactory.getLogger(DailyBugHunterService.class);

    @Autowired
    private DailyBugHunterQuizRepository dailyBugHunterQuizRepository;

    @Autowired
    private GeminiInterviewService geminiInterviewService;

    private boolean isFallbackQuiz(List<BugHunterQuestion> questions) {
        return questions == null || questions.isEmpty()
            || "Recursive Factorial (Java)".equals(questions.get(0).getTitle());
    }

    // Get today's quiz
    public List<BugHunterQuestion> getDailyQuiz() {
        String dateStamp = LocalDateTime.now(ZoneId.of("Asia/Kolkata")).minusHours(1).toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE);
        Optional<DailyBugHunterQuiz> existing = dailyBugHunterQuizRepository.findByDateStamp(dateStamp);
        if (existing.isPresent()) {
            List<BugHunterQuestion> qs = existing.get().getQuestions();
            if (!isFallbackQuiz(qs)) {
                return qs;
            }
            logger.info("Replacing cached fallback Bug Hunter quiz for {}", dateStamp);
            dailyBugHunterQuizRepository.delete(existing.get());
        }
        
        // Generate on-the-fly (self-seeding / fallback)
        logger.info("Daily Bug Hunter quiz not found for date {}, generating on-the-fly...", dateStamp);
        return generateAndSaveQuizForDate(dateStamp);
    }

    // Generate and save quiz for a specific date stamp
    public synchronized List<BugHunterQuestion> generateAndSaveQuizForDate(String dateStamp) {
        // Double check in case another thread generated it while we were waiting
        Optional<DailyBugHunterQuiz> existing = dailyBugHunterQuizRepository.findByDateStamp(dateStamp);
        if (existing.isPresent()) {
            List<BugHunterQuestion> qs = existing.get().getQuestions();
            if (!isFallbackQuiz(qs)) {
                return qs;
            }
            dailyBugHunterQuizRepository.delete(existing.get());
        }

        // Fetch last 4 days' quizzes to exclude their questions
        List<DailyBugHunterQuiz> recent = dailyBugHunterQuizRepository.findTop4ByOrderByDateStampDesc();
        List<String> excludedTitles = new ArrayList<>();
        for (DailyBugHunterQuiz quiz : recent) {
            if (quiz.getQuestions() != null) {
                for (BugHunterQuestion q : quiz.getQuestions()) {
                    excludedTitles.add(q.getTitle());
                }
            }
        }

        logger.info("Generating daily Bug Hunter quiz for {} excluding titles: {}", dateStamp, excludedTitles);
        List<BugHunterQuestion> questions = geminiInterviewService.generateBugHunterQuestions(excludedTitles);

        if (!isFallbackQuiz(questions)) {
            DailyBugHunterQuiz quiz = new DailyBugHunterQuiz();
            quiz.setDateStamp(dateStamp);
            quiz.setQuestions(questions);
            quiz.setCreatedAt(LocalDateTime.now(ZoneId.of("Asia/Kolkata")));

            dailyBugHunterQuizRepository.save(quiz);
            logger.info("Successfully generated and saved daily Bug Hunter quiz for {}", dateStamp);
        } else {
            logger.warn("Skipping DB save for fallback Bug Hunter quiz on {}", dateStamp);
        }

        return questions;
    }
}
