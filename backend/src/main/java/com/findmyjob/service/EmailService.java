package com.findmyjob.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;

@Service
public class EmailService {

    private static final String RESEND_ENDPOINT = "https://api.resend.com/emails";
    private static final String BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final String logoBase64 = loadLogoBase64();

    private String loadLogoBase64() {
        try (InputStream is = getClass().getClassLoader().getResourceAsStream("placementbabai-avatar.png")) {
            if (is == null) return null;
            return Base64.getEncoder().encodeToString(is.readAllBytes());
        } catch (Exception e) {
            System.err.println("Could not load placementbabai-avatar.png: " + e.getMessage());
            return null;
        }
    }

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${spring.mail.username:}")
    private String fromEmail;

    @Value("${resend.api.key:}")
    private String resendApiKey;

    @Value("${resend.from.email:PlacementBabai <onboarding@resend.dev>}")
    private String resendFromEmail;

    @Value("${brevo.api.key:}")
    private String brevoApiKey;

    @Value("${brevo.from.email:}")
    private String brevoFromEmail;

    public boolean sendViaResend(String to, String subject, String htmlBody) {
        return sendViaResend(to, subject, htmlBody, htmlToPlainText(htmlBody));
    }

    public boolean sendViaResend(String to, String subject, String htmlBody, String textBody) {
        if (resendApiKey == null || resendApiKey.isBlank()) {
            return false;
        }
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("from", resendFromEmail);
            payload.put("to", List.of(to));
            payload.put("subject", subject);
            payload.put("html", htmlBody);
            if (textBody != null && !textBody.isBlank()) {
                payload.put("text", textBody);
            }
            if (logoBase64 != null && htmlBody != null && htmlBody.contains("cid:placementbabai-logo")) {
                payload.put("attachments", List.of(Map.of(
                        "content", logoBase64,
                        "filename", "placementbabai-avatar.png",
                        "content_id", "placementbabai-logo"
                )));
            }
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(RESEND_ENDPOINT))
                    .timeout(Duration.ofSeconds(15))
                    .header("Authorization", "Bearer " + resendApiKey.trim())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                System.out.println("Resend email sent to " + to + " (status " + response.statusCode() + ")");
                return true;
            }
            System.err.println("Resend API error for " + to + " (status " + response.statusCode() + "): " + response.body());
            return false;
        } catch (Exception e) {
            System.err.println("Resend API exception for " + to + ": " + e.getMessage());
            return false;
        }
    }

    public void sendOtpEmail(String to, String name, String otp, boolean isPasswordReset, int expiryMinutes) {
        String safeName = escapeHtml(name != null && !name.isBlank() ? name : "there");
        String subject = isPasswordReset
                ? "Password Reset OTP - PlacementBabai"
                : "Verify Your Email OTP - PlacementBabai";
        String heading = isPasswordReset ? "Reset Your Password" : "Verify Your Email Address";
        String intro = isPasswordReset
                ? "We received a request to reset your PlacementBabai password."
                : "Use the verification code below to complete your PlacementBabai registration.";

        String html = wrapEmailTemplate(
                isPasswordReset ? "Account Security · Password Reset" : "Account Security · Email Verification",
                isPasswordReset ? "#eef2ff" : "#eff6ff",
                isPasswordReset ? "#4338ca" : "#1d4ed8",
                isPasswordReset ? "#c7d2fe" : "#bfdbfe",
                heading,
                "<p style='margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;'>Hi <b>" + safeName + "</b>,</p>"
                        + "<p style='margin:0 0 20px;color:#475569;font-size:15px;line-height:1.6;'>" + intro + "</p>"
                        + "<div style='background:#f8fafc;border:2px dashed #93c5fd;border-radius:12px;padding:18px;text-align:center;margin-bottom:20px;'>"
                        + "<div style='font-size:11px;font-weight:700;letter-spacing:1.2px;color:#64748b;text-transform:uppercase;margin-bottom:6px;'>One-Time Password</div>"
                        + "<span style='font-size:32px;font-weight:800;letter-spacing:8px;color:#1d4ed8;'>" + escapeHtml(otp) + "</span>"
                        + "</div>"
                        + "<div style='background:#eff6ff;border-left:4px solid #2563eb;padding:12px 14px;border-radius:6px;font-size:13px;color:#1e40af;'>"
                        + "⏳ This code expires in <b>" + expiryMinutes + " minutes</b> and can only be used once."
                        + "</div>"
                        + "<p style='margin:16px 0 0;font-size:12px;color:#94a3b8;'>If you did not request this, you can safely ignore this email.</p>"
        );

        deliverHtmlEmail(to, subject, html);
    }

    public void sendBookingStatusEmail(
            String to,
            String guestName,
            String mentorName,
            String serviceType,
            String bookingDate,
            String bookingTime,
            String status,
            String meetLink) {
        if (to == null || to.isBlank()) {
            return;
        }
        String safeGuest = escapeHtml(guestName != null && !guestName.isBlank() ? guestName : "there");
        String safeMentor = escapeHtml(mentorName != null && !mentorName.isBlank() ? mentorName : "your mentor");
        String safeService = escapeHtml(serviceType != null && !serviceType.isBlank() ? serviceType : "1:1 Mentorship");
        String safeDate = escapeHtml(bookingDate != null ? bookingDate : "—");
        String safeTime = escapeHtml(bookingTime != null ? bookingTime : "—");
        boolean isScheduled = "SCHEDULED".equalsIgnoreCase(status);

        String subject = isScheduled
                ? "Your Mentorship Meet Link is Ready! - PlacementBabai"
                : "Your Mentorship Session is Confirmed! - PlacementBabai";
        String badgeText = isScheduled ? "ProConnect · Session Scheduled" : "ProConnect · Session Confirmed";
        String badgeBg = isScheduled ? "#eef2ff" : "#ecfdf5";
        String badgeFg = isScheduled ? "#4338ca" : "#047857";
        String badgeBorder = isScheduled ? "#c7d2fe" : "#a7f3d0";
        String heading = isScheduled
                ? "Your Session is Scheduled!"
                : "Session Confirmed by Mentor";
        String intro = isScheduled
                ? "Great news! Your mentorship session with <b>" + safeMentor + "</b> is scheduled and your meeting link is ready below."
                : "Great news! Your mentorship session with <b>" + safeMentor + "</b> has been confirmed by the mentor.";

        String step3Bg = isScheduled ? "#2563eb" : "#e2e8f0";
        String step3Fg = isScheduled ? "#ffffff" : "#64748b";
        String step3Label = isScheduled ? "✓ Meet Link Ready" : "3. Meet Link";
        String progressBar = "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='margin:0 0 18px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;'>"
                + "<tr>"
                + "<td width='33%' align='center' style='font-size:12px;font-weight:700;color:#047857;'>"
                + "<span style='display:inline-block;background:#d1fae5;color:#047857;padding:4px 10px;border-radius:999px;'>✓ Requested</span>"
                + "</td>"
                + "<td width='34%' align='center' style='font-size:12px;font-weight:700;color:#047857;'>"
                + "<span style='display:inline-block;background:#d1fae5;color:#047857;padding:4px 10px;border-radius:999px;'>✓ Confirmed</span>"
                + "</td>"
                + "<td width='33%' align='center' style='font-size:12px;font-weight:700;color:" + step3Fg + ";'>"
                + "<span style='display:inline-block;background:" + step3Bg + ";color:" + step3Fg + ";padding:4px 10px;border-radius:999px;'>" + step3Label + "</span>"
                + "</td>"
                + "</tr></table>";

        String actionBlock;
        if (isScheduled && meetLink != null && !meetLink.isBlank()) {
            String safeLink = escapeHtml(meetLink.trim());
            actionBlock = "<div style='margin:22px 0 8px;text-align:center;'>"
                    + "<a href='" + safeLink + "' style='display:inline-block;background-color:#2563eb;background:linear-gradient(135deg,#2563eb,#4f46e5);color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 28px;border-radius:10px;'>🎥 Join Meeting Now</a>"
                    + "<p style='margin:10px 0 0;font-size:12px;color:#64748b;word-break:break-all;'>Or copy link: <a href='" + safeLink + "' style='color:#2563eb;'>" + safeLink + "</a></p>"
                    + "</div>";
        } else {
            actionBlock = "<div style='margin-top:18px;background:#f0fdf4;border-left:4px solid #16a34a;padding:12px 14px;border-radius:6px;font-size:13px;color:#166534;'>"
                    + "📌 <b>What's next?</b> Your mentor will share the Google Meet / video link shortly before your scheduled time."
                    + "</div>";
        }

        String body = progressBar
                + "<p style='margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;'>Hi <b>" + safeGuest + "</b>,</p>"
                + "<p style='margin:0 0 18px;color:#475569;font-size:15px;line-height:1.6;'>" + intro + "</p>"
                + "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;'>"
                + "<tr>"
                + "<td width='50%' style='padding:14px 18px;border-bottom:1px solid #e2e8f0;border-right:1px solid #e2e8f0;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>👨‍🏫 Mentor</div>"
                + "<div style='font-weight:600;color:#0f172a;'>" + safeMentor + "</div>"
                + "</td>"
                + "<td width='50%' style='padding:14px 18px;border-bottom:1px solid #e2e8f0;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>💼 Service</div>"
                + "<div style='font-weight:600;color:#0f172a;'>" + safeService + "</div>"
                + "</td>"
                + "</tr>"
                + "<tr>"
                + "<td width='50%' style='padding:14px 18px;border-right:1px solid #e2e8f0;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>📅 Date</div>"
                + "<div style='font-weight:600;color:#0f172a;'>" + safeDate + "</div>"
                + "</td>"
                + "<td width='50%' style='padding:14px 18px;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>⏰ Time</div>"
                + "<div style='font-weight:600;color:#0f172a;'>" + safeTime + "</div>"
                + "</td>"
                + "</tr>"
                + "</table>"
                + actionBlock;

        String html = wrapEmailTemplate(badgeText, badgeBg, badgeFg, badgeBorder, heading, body);
        deliverHtmlEmailAsync(to, subject, html);
    }

    public void sendMentorStatusEmail(String to, String name, String username, boolean approved) {
        if (to == null || to.isBlank()) {
            return;
        }
        String safeName = escapeHtml(name != null && !name.isBlank() ? name : "there");
        String safeUsername = escapeHtml(username != null && !username.isBlank() ? username : to);

        String subject = approved
                ? "Welcome to PlacementBabai ProConnect — Mentor Application Approved!"
                : "PlacementBabai Mentor Application Update";
        String badgeText = approved ? "ProConnect · Mentor Approved" : "ProConnect · Application Update";
        String badgeBg = approved ? "#ecfdf5" : "#fef2f2";
        String badgeFg = approved ? "#047857" : "#b91c1c";
        String badgeBorder = approved ? "#a7f3d0" : "#fecaca";
        String heading = approved
                ? "Congratulations! You're Now a PlacementBabai Mentor"
                : "Update on Your Mentor Application";

        String body;
        if (approved) {
            body = "<p style='margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;'>Hi <b>" + safeName + "</b>,</p>"
                    + "<p style='margin:0 0 18px;color:#475569;font-size:15px;line-height:1.6;'>Great news! Our team has reviewed and <b>approved</b> your application to join <b>PlacementBabai ProConnect</b> as a mentor.</p>"
                    + "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:18px;'>"
                    + "<tr>"
                    + "<td width='50%' style='padding:14px 18px;border-right:1px solid #e2e8f0;font-size:14px;color:#334155;'>"
                    + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>👤 Mentor Username</div>"
                    + "<div style='font-weight:600;color:#0f172a;'>" + safeUsername + "</div>"
                    + "</td>"
                    + "<td width='50%' style='padding:14px 18px;font-size:14px;color:#334155;'>"
                    + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>✅ Account Status</div>"
                    + "<div style='font-weight:600;color:#047857;'>Approved &amp; Active</div>"
                    + "</td>"
                    + "</tr></table>"
                    + "<div style='background:#f0fdf4;border-left:4px solid #16a34a;padding:12px 14px;border-radius:6px;font-size:13px;color:#166534;'>"
                    + "🚀 <b>Next Step:</b> Log in to your Mentor Dashboard using your username/email and password to customize your profile, add mentorship services, and start accepting 1:1 bookings."
                    + "</div>";
        } else {
            body = "<p style='margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;'>Hi <b>" + safeName + "</b>,</p>"
                    + "<p style='margin:0 0 16px;color:#475569;font-size:15px;line-height:1.6;'>Thank you for your interest in mentoring with <b>PlacementBabai ProConnect</b>. After reviewing your application, we are unable to approve it at this time.</p>"
                    + "<p style='margin:0;font-size:13px;color:#64748b;'>You are welcome to update your profile experience and re-apply in the future.</p>";
        }

        String html = wrapEmailTemplate(badgeText, badgeBg, badgeFg, badgeBorder, heading, body);
        deliverHtmlEmailAsync(to, subject, html);
    }

    public void sendUserWelcomeEmail(String to, String fullName, String username) {
        if (to == null || to.isBlank()) {
            return;
        }
        String safeName = escapeHtml(fullName != null && !fullName.isBlank() ? fullName : "there");
        String safeUsername = escapeHtml(username != null && !username.isBlank() ? username : to);

        String subject = "Welcome to PlacementBabai! Your Account is Ready";
        String body = "<p style='margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;'>Hi <b>" + safeName + "</b>,</p>"
                + "<p style='margin:0 0 18px;color:#475569;font-size:15px;line-height:1.6;'>Welcome to <b>PlacementBabai</b>! Your account has been successfully created and verified.</p>"
                + "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:18px;'>"
                + "<tr>"
                + "<td width='50%' style='padding:14px 18px;border-right:1px solid #e2e8f0;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>👤 Username</div>"
                + "<div style='font-weight:600;color:#0f172a;'>" + safeUsername + "</div>"
                + "</td>"
                + "<td width='50%' style='padding:14px 18px;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>✅ Account Status</div>"
                + "<div style='font-weight:600;color:#047857;'>Verified &amp; Active</div>"
                + "</td>"
                + "</tr></table>"
                + "<div style='background:#eff6ff;border-left:4px solid #2563eb;padding:12px 14px;border-radius:6px;font-size:13px;color:#1e40af;'>"
                + "🎯 <b>Explore PlacementBabai:</b> Discover curated job openings, book 1:1 sessions with industry mentors on <b>ProConnect</b>, and level up your skills with <b>PracticeHub</b>."
                + "</div>";

        String html = wrapEmailTemplate("Welcome · Account Created", "#ecfdf5", "#047857", "#a7f3d0", "Welcome to PlacementBabai!", body);
        deliverHtmlEmailAsync(to, subject, html);
    }

    public void sendAdminWelcomeEmail(String to, String fullName, String username, String temporaryPassword) {
        if (to == null || to.isBlank()) {
            return;
        }
        String safeName = escapeHtml(fullName != null && !fullName.isBlank() ? fullName : "there");
        String safeUsername = escapeHtml(username != null && !username.isBlank() ? username : to);
        String safeTempPassword = escapeHtml(temporaryPassword != null ? temporaryPassword : "");

        String subject = "Congratulations! You are now an Admin on PlacementBabai";
        String body = "<p style='margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;'>Hi <b>" + safeName + "</b>,</p>"
                + "<p style='margin:0 0 18px;color:#475569;font-size:15px;line-height:1.6;'>Congratulations! You have been granted <b>Admin</b> access on <b>PlacementBabai</b>.</p>"
                + "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:18px;'>"
                + "<tr>"
                + "<td width='50%' style='padding:14px 18px;border-right:1px solid #e2e8f0;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>👤 Admin Username</div>"
                + "<div style='font-weight:600;color:#0f172a;'>" + safeUsername + "</div>"
                + "</td>"
                + "<td width='50%' style='padding:14px 18px;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>🔑 Temporary Password</div>"
                + "<div style='font-weight:700;color:#0f172a;font-family:monospace;'>" + safeTempPassword + "</div>"
                + "</td>"
                + "</tr></table>"
                + "<div style='background:#fffbeb;border-left:4px solid #f59e0b;padding:12px 14px;border-radius:6px;font-size:13px;color:#92400e;'>"
                + "🔐 <b>Action Required:</b> Please log in to the Admin Dashboard using these credentials and reset/update your password from your <b>Admin Profile</b> right away."
                + "</div>";

        String html = wrapEmailTemplate("Admin Access Granted", "#eff6ff", "#1d4ed8", "#bfdbfe", "Welcome to the Admin Team!", body);
        deliverHtmlEmailAsync(to, subject, html);
    }

    public void sendMentorApplicationReceivedEmail(String to, String name, String username) {
        if (to == null || to.isBlank()) {
            return;
        }
        String safeName = escapeHtml(name != null && !name.isBlank() ? name : "there");
        String safeUsername = escapeHtml(username != null && !username.isBlank() ? username : to);

        String subject = "We Received Your Mentor Application! - PlacementBabai";
        String body = "<p style='margin:0 0 12px;color:#334155;font-size:15px;line-height:1.6;'>Hi <b>" + safeName + "</b>,</p>"
                + "<p style='margin:0 0 18px;color:#475569;font-size:15px;line-height:1.6;'>Thank you for applying to become a mentor on <b>PlacementBabai ProConnect</b>! We have received your request.</p>"
                + "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;margin-bottom:18px;'>"
                + "<tr>"
                + "<td width='50%' style='padding:14px 18px;border-right:1px solid #e2e8f0;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>👤 Mentor Username</div>"
                + "<div style='font-weight:600;color:#0f172a;'>" + safeUsername + "</div>"
                + "</td>"
                + "<td width='50%' style='padding:14px 18px;font-size:14px;color:#334155;'>"
                + "<div style='font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px;'>⏳ Application Status</div>"
                + "<div style='font-weight:600;color:#b45309;'>Under Review</div>"
                + "</td>"
                + "</tr></table>"
                + "<div style='background:#fffbeb;border-left:4px solid #f59e0b;padding:12px 14px;border-radius:6px;font-size:13px;color:#92400e;'>"
                + "📋 <b>What's next?</b> Our team will review your profile details and get back to you via email shortly once your mentor account is approved."
                + "</div>";

        String html = wrapEmailTemplate("ProConnect · Application Received", "#fffbeb", "#b45309", "#fde68a", "We Received Your Mentor Request!", body);
        deliverHtmlEmailAsync(to, subject, html);
    }

    private String wrapEmailTemplate(String badgeText, String badgeBg, String badgeFg, String badgeBorder, String heading, String bodyHtml) {
        String logoCell = logoBase64 != null
                ? "<td width='62' valign='middle' style='padding-right:14px;'>"
                + "<img src='cid:placementbabai-logo' alt='PB' width='56' height='56' style='display:block;width:56px;height:56px;border-radius:999px;border:none;background:transparent;object-fit:cover;color:#f97316;font-weight:800;font-size:18px;line-height:56px;text-align:center;' />"
                + "</td>"
                : "";
        return "<div style='background-color:#f1f5f9;padding:16px 8px;font-family:Arial,Helvetica,sans-serif;'>"
                + "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' bgcolor='#ffffff' style='max-width:760px;width:100%;margin:0 auto;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;'>"
                + "<tr><td bgcolor='#0f172a' style='background-color:#0f172a;background:linear-gradient(135deg,#0b1120 0%,#172554 55%,#312e81 100%);padding:22px 28px;text-align:left;'>"
                + "<table role='presentation' width='100%' cellpadding='0' cellspacing='0'><tr>"
                + logoCell
                + "<td valign='middle'>"
                + "<div style='font-size:21px;font-weight:800;color:#ffffff;letter-spacing:0.2px;'>Placement<span style='color:#f97316;'>Babai</span></div>"
                + "<div style='font-size:12px;color:#cbd5e1;margin-top:3px;'>Your Career Buddy! · Connect. Learn. Grow.</div>"
                + "</td>"
                + "</tr></table>"
                + "</td></tr>"
                + "<tr><td style='padding:26px 28px;'>"
                + "<div style='display:inline-block;background:" + badgeBg + ";color:" + badgeFg + ";border:1px solid " + badgeBorder + ";font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;padding:5px 12px;border-radius:999px;margin-bottom:14px;'>" + badgeText + "</div>"
                + "<h2 style='margin:0 0 16px;font-size:22px;color:#0f172a;line-height:1.3;'>" + heading + "</h2>"
                + bodyHtml
                + "</td></tr>"
                + "<tr><td bgcolor='#0f172a' style='background-color:#0f172a;padding:16px 28px;text-align:center;font-size:12px;color:#cbd5e1;'>"
                + "© Placement<span style='color:#f97316;font-weight:700;'>Babai</span> · ProConnect Mentorship"
                + "</td></tr>"
                + "</table>"
                + "</div>";
    }

    private String htmlToPlainText(String html) {
        if (html == null || html.isBlank()) {
            return "";
        }
        String text = html
                .replaceAll("(?i)<(br|tr|p|div|h[1-6]|li)[^>]*>", "\n")
                .replaceAll("(?i)<td[^>]*>", " ")
                .replaceAll("<[^>]+>", "")
                .replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&nbsp;", " ")
                .replaceAll("[ \\t]+", " ")
                .replaceAll("\\n[ \\t]+", "\n")
                .replaceAll("\\n{3,}", "\n\n")
                .trim();
        return text;
    }

    private void deliverHtmlEmailAsync(String to, String subject, String html) {
        CompletableFuture.runAsync(() -> {
            try {
                deliverHtmlEmail(to, subject, html);
            } catch (Exception e) {
                System.err.println("Async email delivery failed for " + to + ": " + e.getMessage());
            }
        });
    }

    private boolean sendViaBrevo(String to, String subject, String htmlBody, String textBody) {
        if (brevoApiKey == null || brevoApiKey.isBlank()) {
            return false;
        }
        String senderEmail = (brevoFromEmail != null && !brevoFromEmail.isBlank()) ? brevoFromEmail.trim() : fromEmail;
        if (senderEmail == null || senderEmail.isBlank()) {
            System.err.println("Brevo skipped: set BREVO_FROM_EMAIL or MAIL_USERNAME.");
            return false;
        }
        try {
            String cleanHtml = htmlBody != null
                    ? htmlBody.replaceAll(
                            "<img src='cid:placementbabai-logo'[^>]*>",
                            "<div style='width:52px;height:52px;border-radius:999px;background:#1e3a8a;border:2px solid #f97316;color:#ffffff;font-weight:800;font-size:18px;line-height:52px;text-align:center;'>P<span style='color:#f97316;'>B</span></div>")
                    : "";
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("sender", Map.of("name", "PlacementBabai", "email", senderEmail));
            payload.put("to", List.of(Map.of("email", to)));
            payload.put("subject", subject);
            payload.put("htmlContent", cleanHtml);
            if (textBody != null && !textBody.isBlank()) {
                payload.put("textContent", textBody);
            }
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(BREVO_ENDPOINT))
                    .timeout(Duration.ofSeconds(15))
                    .header("api-key", brevoApiKey.trim())
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                System.out.println("Brevo email sent to " + to + " (status " + response.statusCode() + ")");
                return true;
            }
            System.err.println("Brevo API error for " + to + " (status " + response.statusCode() + "): " + response.body());
            return false;
        } catch (Exception e) {
            System.err.println("Brevo API exception for " + to + ": " + e.getMessage());
            return false;
        }
    }

    private void deliverHtmlEmail(String to, String subject, String html) {
        String plainText = htmlToPlainText(html);
        if (sendViaResend(to, subject, html, plainText)) {
            return;
        }
        if (sendViaBrevo(to, subject, html, plainText)) {
            return;
        }

        if (mailSender != null && fromEmail != null && !fromEmail.isEmpty()) {
            try {
                org.springframework.mail.javamail.MimeMessageHelper helper =
                        new org.springframework.mail.javamail.MimeMessageHelper(mailSender.createMimeMessage(), true, "utf-8");
                helper.setFrom(fromEmail, "PlacementBabai");
                helper.setTo(to);
                helper.setSubject(subject);
                helper.setText(plainText, html);
                if (html != null && html.contains("cid:placementbabai-logo")) {
                    ClassPathResource logoRes = new ClassPathResource("placementbabai-avatar.png");
                    if (logoRes.exists()) {
                        helper.addInline("placementbabai-logo", logoRes, "image/png");
                    }
                }
                mailSender.send(helper.getMimeMessage());
                System.out.println("Gmail SMTP email sent to " + to);
                return;
            } catch (Exception e) {
                System.err.println("Fallback JavaMail failed for " + to + ": " + e.getMessage());
            }
        }
        System.err.println("Email not delivered to " + to + ": configure RESEND_API_KEY in backend environment.");
    }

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
