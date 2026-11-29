package com.findmyjob.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @org.springframework.beans.factory.annotation.Value("${spring.mail.username:}")
    private String fromEmail;

    public void sendResetCode(String to, String code) {
        System.out.println("DEBUG: Code for " + to + " is " + code);
        
        if (mailSender == null || fromEmail == null || fromEmail.isEmpty()) {
            System.out.println("Email ignored - No JavaMailSender or MAIL_USERNAME configured.");
            return;
        }

        try {
            System.out.println("Attempting to send reset code to " + to + " via " + fromEmail + "...");
            
            org.springframework.mail.javamail.MimeMessageHelper helper = new org.springframework.mail.javamail.MimeMessageHelper(mailSender.createMimeMessage(), "utf-8");
            helper.setFrom(fromEmail, "PlacementBabai");
            helper.setTo(to);
            helper.setSubject("Password Reset Code - PlacementBabai");
            helper.setText("Your password reset code is: <b>" + code + "</b><br><br>This code will expire in 10 minutes.", true);
            
            mailSender.send(helper.getMimeMessage());
            System.out.println("Email SENT SUCCESS for " + to);
        } catch (Exception e) {
            System.err.println("Email failed to send for " + to + ": " + e.getMessage());
            e.printStackTrace();
        }
    }

    public void sendMentorVerificationEmail(String to, String name, String token) {
        System.out.println("DEBUG: Mentor email verification token for " + to + " is " + token);

        if (mailSender == null || fromEmail == null || fromEmail.isEmpty()) {
            System.out.println("Email ignored - No JavaMailSender or MAIL_USERNAME configured.");
            return;
        }

        try {
            org.springframework.mail.javamail.MimeMessageHelper helper = new org.springframework.mail.javamail.MimeMessageHelper(mailSender.createMimeMessage(), "utf-8");
            helper.setFrom(fromEmail, "PlacementBabai");
            helper.setTo(to);
            helper.setSubject("Verify Your Mentor Email - PlacementBabai");
            helper.setText(
                "Hi " + (name != null ? name : "Mentor") + ",<br><br>"
                + "Thank you for applying to become a mentor on PlacementBabai.<br>"
                + "Your email verification token is: <b>" + token + "</b>",
                true
            );
            mailSender.send(helper.getMimeMessage());
        } catch (Exception e) {
            System.err.println("Verification email failed to send for " + to + ": " + e.getMessage());
        }
    }

    public void sendUserVerificationOtp(String to, String fullName, String otp) {
        System.out.println("DEBUG: User account verification OTP sent for " + to);

        if (mailSender == null || fromEmail == null || fromEmail.isEmpty()) {
            System.out.println("Email ignored - No JavaMailSender or MAIL_USERNAME configured.");
            return;
        }

        try {
            org.springframework.mail.javamail.MimeMessageHelper helper = new org.springframework.mail.javamail.MimeMessageHelper(mailSender.createMimeMessage(), "utf-8");
            helper.setFrom(fromEmail, "PlacementBabai");
            helper.setTo(to);
            helper.setSubject("Verify Your PlacementBabai Account");
            helper.setText(
                "Hi " + (fullName != null ? fullName : "there") + ",<br><br>"
                + "Your PlacementBabai account verification OTP is: <b>" + otp + "</b><br><br>"
                + "This code will expire in 15 minutes.",
                true
            );
            mailSender.send(helper.getMimeMessage());
        } catch (Exception e) {
            System.err.println("User OTP email failed to send for " + to + ": " + e.getMessage());
        }
    }

    private String escapeHtml(String input) {
        if (input == null) return "";
        return input.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }

    public void sendBookingConfirmationToUser(com.findmyjob.model.Booking booking) {
        if (booking == null || booking.getGuestEmail() == null || booking.getGuestEmail().isBlank()) {
            return;
        }
        System.out.println("DEBUG: Booking confirmation [" + booking.getBookingReference() + "] for user " + booking.getGuestEmail());

        if (mailSender == null || fromEmail == null || fromEmail.isEmpty()) {
            System.out.println("Email ignored - No JavaMailSender or MAIL_USERNAME configured.");
            return;
        }

        try {
            org.springframework.mail.javamail.MimeMessageHelper helper = new org.springframework.mail.javamail.MimeMessageHelper(mailSender.createMimeMessage(), "utf-8");
            helper.setFrom(fromEmail, "PlacementBabai");
            helper.setTo(booking.getGuestEmail());
            helper.setSubject("Booking Received (" + booking.getBookingReference() + ") - PlacementBabai");
            String priceText = (booking.getPrice() == null || booking.getPrice() <= 0)
                    ? "Free"
                    : "₹" + Math.round(booking.getPrice());
            helper.setText(
                "Hi " + escapeHtml(booking.getGuestName()) + ",<br><br>"
                + "Your 1:1 mentorship booking request has been received!<br><br>"
                + "<b>Booking Reference:</b> " + escapeHtml(booking.getBookingReference()) + "<br>"
                + "<b>Mentor:</b> " + escapeHtml(booking.getMentorName()) + "<br>"
                + "<b>Service:</b> " + escapeHtml(booking.getServiceType()) + "<br>"
                + "<b>Duration:</b> " + (booking.getDurationMinutes() != null ? booking.getDurationMinutes() : 30) + " mins<br>"
                + "<b>Date &amp; Time:</b> " + escapeHtml(booking.getBookingDate()) + " at " + escapeHtml(booking.getBookingTime()) + "<br>"
                + "<b>Amount:</b> " + priceText + "<br><br>"
                + "You will be notified once the mentor confirms your session.",
                true
            );
            mailSender.send(helper.getMimeMessage());
        } catch (Exception e) {
            System.err.println("Booking confirmation email failed for user " + booking.getGuestEmail() + ": " + e.getMessage());
        }
    }

    public void sendBookingNotificationToMentor(com.findmyjob.model.Booking booking) {
        if (booking == null || booking.getMentorEmail() == null || booking.getMentorEmail().isBlank()) {
            return;
        }
        System.out.println("DEBUG: New booking notification [" + booking.getBookingReference() + "] for mentor " + booking.getMentorEmail());

        if (mailSender == null || fromEmail == null || fromEmail.isEmpty()) {
            System.out.println("Email ignored - No JavaMailSender or MAIL_USERNAME configured.");
            return;
        }

        try {
            org.springframework.mail.javamail.MimeMessageHelper helper = new org.springframework.mail.javamail.MimeMessageHelper(mailSender.createMimeMessage(), "utf-8");
            helper.setFrom(fromEmail, "PlacementBabai");
            helper.setTo(booking.getMentorEmail());
            helper.setSubject("New 1:1 Booking Request (" + booking.getBookingReference() + ") - PlacementBabai");
            helper.setText(
                "Hi " + escapeHtml(booking.getMentorName()) + ",<br><br>"
                + "You have a new 1:1 mentorship booking request:<br><br>"
                + "<b>Booking Reference:</b> " + escapeHtml(booking.getBookingReference()) + "<br>"
                + "<b>Student:</b> " + escapeHtml(booking.getGuestName()) + " (" + escapeHtml(booking.getGuestEmail()) + ")<br>"
                + "<b>WhatsApp:</b> " + escapeHtml(booking.getGuestWhatsapp()) + "<br>"
                + "<b>Service:</b> " + escapeHtml(booking.getServiceType()) + " (" + (booking.getDurationMinutes() != null ? booking.getDurationMinutes() : 30) + " mins)<br>"
                + "<b>Date &amp; Time:</b> " + escapeHtml(booking.getBookingDate()) + " at " + escapeHtml(booking.getBookingTime()) + "<br>"
                + (booking.getCustomRequest() != null && !booking.getCustomRequest().isBlank()
                        ? "<b>Notes:</b> " + escapeHtml(booking.getCustomRequest()) + "<br>"
                        : "")
                + "<br>Please review and confirm this booking in your Mentor Dashboard.",
                true
            );
            mailSender.send(helper.getMimeMessage());
        } catch (Exception e) {
            System.err.println("Booking notification email failed for mentor " + booking.getMentorEmail() + ": " + e.getMessage());
        }
    }
}
