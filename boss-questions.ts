import type { Card } from "./questions.ts";
export const challenges: Card[][] = [
  [
    {
      kind: "choice",
      text: "Đơn vị đo hiệu điện thế là gì?",
      options: ["Ampe", "Vôn", "Oát", "Niutơn"],
      answer: "Vôn",
      explanation: "Hiệu điện thế đo bằng vôn, kí hiệu V.",
      focus: "Vôn kế đo hiệu điện thế giữa hai điểm.",
    },
    {
      kind: "boolean",
      text: "Trong mạch điện chỉ gồm pin, dây dẫn, công tắc và đèn mắc nối tiếp, đèn vẫn sáng khi mở công tắc ngắt mạch.",
      options: ["Đúng", "Sai"],
      answer: "Sai",
      explanation: "Khi ngắt mạch, dòng điện không thể chạy qua đèn.",
      focus: "Mạch phải kín để duy trì dòng điện.",
    },
    {
      kind: "number",
      text: "Một xe chạy đều với tốc độ 4 m/s trong 15 s. Xe đi được bao nhiêu mét? Chỉ nhập số.",
      answer: "60",
      explanation: "Quãng đường là 4 × 15 = 60 m.",
      focus: "Chuyển động đều có s = v × t.",
    },
  ],
  [
    {
      kind: "choice",
      text: "Chất nào sau đây là đơn chất?",
      options: ["CO₂", "H₂O", "O₂", "NaCl"],
      answer: "O₂",
      explanation: "O₂ chỉ gồm các nguyên tử oxygen.",
      focus: "Đơn chất do một nguyên tố hóa học tạo nên.",
    },
    {
      kind: "boolean",
      text: "Hòa tan 5 g đường vào 95 g nước, không có hao hụt, thu được 100 g dung dịch.",
      options: ["Đúng", "Sai"],
      answer: "Đúng",
      explanation: "Khối lượng dung dịch là 5 + 95 = 100 g.",
      focus: "Khối lượng dung dịch gồm khối lượng chất tan và dung môi.",
    },
    {
      kind: "number",
      text: "Ba phân tử H₂O có tổng cộng bao nhiêu nguyên tử hydrogen?",
      answer: "6",
      explanation:
        "Mỗi phân tử có 2 nguyên tử hydrogen nên 3 phân tử có 3 × 2 = 6.",
      focus: "Phân biệt số phân tử với số nguyên tử trong mỗi phân tử.",
    },
  ],
  [
    {
      kind: "choice",
      text: "Bộ phận nào của rễ cây trên cạn trực tiếp làm tăng diện tích hấp thụ nước?",
      options: ["Chóp rễ", "Lông hút", "Mạch gỗ", "Mạch rây"],
      answer: "Lông hút",
      explanation:
        "Nhiều lông hút mảnh làm tăng diện tích tiếp xúc của rễ với đất.",
      focus: "Hình dạng tế bào phù hợp với chức năng.",
    },
    {
      kind: "boolean",
      text: "Quang hợp ở cây xanh giải phóng khí oxygen.",
      options: ["Đúng", "Sai"],
      answer: "Đúng",
      explanation: "Khi có ánh sáng, cây xanh quang hợp và giải phóng oxygen.",
      focus: "Quang hợp tạo chất hữu cơ và giải phóng oxygen.",
    },
    {
      kind: "number",
      text: "Có 5 tế bào. Mỗi tế bào phân đôi sau mỗi đợt. Sau 3 đợt, nếu không tế bào nào chết, có bao nhiêu tế bào?",
      answer: "40",
      explanation: "Số tế bào tăng từ 5 lên 10, rồi 20, rồi 40.",
      focus: "Mỗi đợt phân đôi đồng loạt làm số tế bào tăng gấp đôi.",
    },
  ],
];
