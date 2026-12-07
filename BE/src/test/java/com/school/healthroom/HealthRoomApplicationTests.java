package com.school.healthroom;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.school.healthroom.domain.healthlog.dto.HealthLogDto;
import com.school.healthroom.domain.healthlog.service.HealthLogService;
import com.school.healthroom.domain.medicine.dto.MedicineDto;
import com.school.healthroom.domain.medicine.service.MedicineService;
import com.school.healthroom.domain.setting.service.SystemSettingService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class HealthRoomApplicationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private MedicineService medicineService;

    @Autowired
    private HealthLogService healthLogService;

    @Autowired
    private SystemSettingService systemSettingService;

    @Test
    void jwtTokenTypeSeparationWorks() throws Exception {
        MvcResult loginRes = mockMvc.perform(post("/api/admin/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"loginId\":\"admin\",\"password\":\"admin1234\"}"))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode data = objectMapper.readTree(loginRes.getResponse().getContentAsString()).get("data");
        String accessToken = data.get("accessToken").asText();
        String refreshToken = data.get("refreshToken").asText();

        // Access token allows admin endpoint
        mockMvc.perform(get("/api/admin/dashboard")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk());

        // Refresh token MUST NOT be accepted as an access token
        mockMvc.perform(get("/api/admin/dashboard")
                        .header("Authorization", "Bearer " + refreshToken))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void medicineStockIntegrityOnUpdateAndExpiredPurge() {
        // 1. Purchase 10 tablets 10 years ago
        medicineService.createPurchase(new MedicineDto.PurchaseSaveRequest(
                LocalDate.now().minusYears(10),
                "MED_TEST",
                "테스트진통제",
                "정",
                10,
                100L,
                1000L,
                "테스트제약",
                null
        ));

        // 2. Purge expired data (default 5 years) -> stock of 10 must carry over instead of vanishing to 0
        systemSettingService.deleteExpiredData();
        List<MedicineDto.LedgerResponse> afterPurge = medicineService.getLedgers(null, null, "MED_TEST");
        assertThat(afterPurge).hasSize(1);
        assertThat(afterPurge.get(0).getStockQuantity()).isEqualTo(10);

        // 3. Create health log dispensing 2 tablets -> stock becomes 8
        HealthLogDto.Response created = healthLogService.createHealthLog(new HealthLogDto.SaveRequest(
                LocalDate.now(),
                null,
                1, 1, 1, "홍길동", "남",
                "SYM_01", "두통", "TRT_01", "진통제 투여", "메모1",
                List.of(new HealthLogDto.MedicineItemRequest("MED_TEST", "테스트진통제", 2))
        ));
        int ledgerCountBefore = medicineService.getLedgers(null, null, "MED_TEST").size();

        // 4. Update memo only (same medicines) -> must NOT spam extra IN/OUT ledger entries
        healthLogService.updateHealthLog(created.getId(), new HealthLogDto.SaveRequest(
                LocalDate.now(),
                null,
                1, 1, 1, "홍길동", "남",
                "SYM_01", "두통", "TRT_01", "진통제 투여", "메모만 수정",
                List.of(new HealthLogDto.MedicineItemRequest("MED_TEST", "테스트진통제", 2))
        ));
        List<MedicineDto.LedgerResponse> afterMemoEdit = medicineService.getLedgers(null, null, "MED_TEST");
        assertThat(afterMemoEdit).hasSize(ledgerCountBefore);
        assertThat(afterMemoEdit.get(0).getStockQuantity()).isEqualTo(8);
    }
}
