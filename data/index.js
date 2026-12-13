(function () {
  const parts = window.QUIZ_DATA_PARTS || {};
  const ltcQuestions = [
    ...(parts.ltc_1 || []),
    ...(parts.ltc_2 || [])
  ];

  const topics = [
    {
      id: "ltc-ansc",
      group: "Lý thuyết chung ANSC",
      title: "Câu hỏi ôn tập Lý thuyết chung ANSC (290 câu)",
      questions: ltcQuestions
    },
    ...(parts.chuyen_de_1 || []),
    ...(parts.chuyen_de_2 || []),
    ...(parts.nghiep_vu_1 || []),
    ...(parts.nghiep_vu_2 || []),
    ...(parts.nghiep_vu_3 || []),
    ...(parts.nghiep_vu_4 || [])
  ];

  window.QUIZ_TOPICS = topics;
})();
