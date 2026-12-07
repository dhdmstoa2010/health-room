package com.school.healthroom;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.security.servlet.UserDetailsServiceAutoConfiguration;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

@EnableJpaAuditing
@SpringBootApplication(exclude = {UserDetailsServiceAutoConfiguration.class})
public class HealthRoomApplication {

    public static void main(String[] args) {
        configureRailwayMysqlUrlIfPresent();
        SpringApplication.run(HealthRoomApplication.class, args);
    }

    private static void configureRailwayMysqlUrlIfPresent() {
        if (hasText(System.getenv("SPRING_DATASOURCE_URL"))
                || hasText(System.getenv("DB_URL"))
                || hasText(System.getenv("MYSQLHOST"))) {
            return;
        }
        String rawUrl = firstHasText(
                System.getenv("MYSQL_URL"),
                System.getenv("DATABASE_URL"),
                System.getenv("MYSQL_PUBLIC_URL")
        );
        if (!hasText(rawUrl) || !rawUrl.startsWith("mysql://")) {
            return;
        }
        try {
            URI uri = URI.create(rawUrl);
            String host = uri.getHost();
            if (!hasText(host)) {
                return;
            }
            int port = uri.getPort() > 0 ? uri.getPort() : 3306;
            String path = uri.getPath();
            String dbName = (path != null && path.length() > 1) ? path.substring(1) : "railway";
            String jdbcUrl = String.format(
                    "jdbc:mysql://%s:%d/%s?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Seoul&characterEncoding=UTF-8",
                    host, port, dbName
            );
            System.setProperty("DB_URL", jdbcUrl);

            String userInfo = uri.getRawUserInfo();
            if (hasText(userInfo)) {
                int colon = userInfo.indexOf(':');
                if (colon >= 0) {
                    System.setProperty("DB_USERNAME", URLDecoder.decode(userInfo.substring(0, colon), StandardCharsets.UTF_8));
                    System.setProperty("DB_PASSWORD", URLDecoder.decode(userInfo.substring(colon + 1), StandardCharsets.UTF_8));
                } else {
                    System.setProperty("DB_USERNAME", URLDecoder.decode(userInfo, StandardCharsets.UTF_8));
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static String firstHasText(String... values) {
        for (String v : values) {
            if (hasText(v)) {
                return v;
            }
        }
        return null;
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
