// Realistic-looking demo documents. Each entry represents what an OCR
// pass would have produced from a scanned PDF / image. Field values are
// embedded so the regex-based extractor can pick them up.

export const SAMPLE_SUBMISSIONS = [
  {
    label: 'Insurance claim — clean pack',
    source: 'mailroom_scanner',
    documents: [
      {
        filename: 'claim_form_BCK_clean.pdf',
        documentType: 'claim_form',
        mimeType: 'application/pdf',
        text: `MOTOR INSURANCE CLAIM FORM
Document type: Claim Form
From: Jane Holloway <jholloway@example.co.uk>
Name: Jane Holloway
Policy number: POL-204918
Claim reference: CLM-77231
Date of birth: 14/03/1981
Address: 12 Oak Lane, Manchester, M14 5RT
Description of loss: Vehicle damaged in collision on 3 April 2026.
The insured is requesting settlement under the comprehensive policy.`
      },
      {
        filename: 'incident_report_BCK_clean.pdf',
        documentType: 'incident_report',
        mimeType: 'application/pdf',
        text: `INCIDENT REPORT
Name: Jane Holloway
Policy: POL-204918
Claim: CLM-77231
Address: 12 Oak Lane, Manchester
Witness statement attached. Police reference 224/2026.`
      }
    ]
  },
  {
    label: 'Deceased account transfer — missing ID',
    source: 'email_intake',
    documents: [
      {
        filename: 'cover_letter_estate_morris.pdf',
        documentType: 'correspondence',
        mimeType: 'application/pdf',
        text: `Dear Sirs,
We act as executors for the estate of the deceased, Mr. Albert Morris, who died on 11 February 2026.
Please find enclosed the death certificate. Kindly arrange transfer of policy POL-118345 to the estate.
Sender: Whitfield & Co Solicitors
Name: Albert Morris
Date of birth: 02/06/1942
Date of death: 11/02/2026
Policy number: POL-118345`
      },
      {
        filename: 'death_certificate_morris.pdf',
        documentType: 'death_certificate',
        mimeType: 'application/pdf',
        text: `CERTIFIED COPY OF AN ENTRY
Name: Albert Morris
Date of death: 11/02/2026
Place of death: Leeds General Infirmary
Cause of death: Natural causes
This is a certified copy of an entry in the register of deaths.`
      }
      // Note: no proof_of_id document -> rules engine will flag exception.
    ]
  },
  {
    label: 'Pension transfer — partial details',
    source: 'mailroom_scanner',
    documents: [
      {
        filename: 'pension_transfer_form_kennedy.pdf',
        documentType: 'pension_transfer_form',
        mimeType: 'application/pdf',
        text: `PRIVATE PENSION TRANSFER REQUEST
Document type: Pension Transfer Form
Sender: Aurora Wealth IFA
Name: Sandra Kennedy
Pension account reference: PEN-559020
Existing scheme: Aurora Personal Pension
Receiving scheme: Cromwell Retirement Plan
Customer signature on file. Please process transfer.`
        // No DOB -> missing required field.
      }
    ]
  },
  {
    label: 'General correspondence resembling a claim',
    source: 'email_intake',
    documents: [
      {
        filename: 'enquiry_letter_yates.pdf',
        documentType: 'correspondence',
        mimeType: 'application/pdf',
        text: `Dear Customer Services,
I am writing to enquire about the recent letter regarding my policy.
There has been some incident at my home address but I am NOT making a claim at this stage,
I just want to understand my options.
Name: Marcus Yates
Policy number: POL-330771
Address: 4 Beech Avenue, Bristol, BS6 7TN
Kind regards,
Marcus Yates`
      }
    ]
  },
  {
    label: 'Duplicate insurance claim — same policy & claimant',
    source: 'mailroom_scanner',
    documents: [
      {
        filename: 'claim_form_BCK_dupe.pdf',
        documentType: 'claim_form',
        mimeType: 'application/pdf',
        text: `MOTOR INSURANCE CLAIM FORM (resubmission)
Name: Jane Holloway
Policy number: POL-204918
Claim reference: CLM-77231
Date of birth: 14/03/1981
Address: 12 Oak Lane, Manchester, M14 5RT
Note from sender: re-sending in case the first copy was lost.`
      }
    ]
  },
  {
    label: 'Identity verification — name mismatch across docs',
    source: 'mailroom_scanner',
    documents: [
      {
        filename: 'cover_letter_chen.pdf',
        documentType: 'correspondence',
        mimeType: 'application/pdf',
        text: `Dear Sir/Madam,
Please find enclosed my passport for identity verification on policy POL-446201.
Yours faithfully,
Name: Wei Chen
Address: 88 Elm Court, London, E2 9PA
Date of birth: 22/11/1979`
      },
      {
        filename: 'passport_chen.png',
        documentType: 'proof_of_id',
        mimeType: 'image/png',
        text: `UNITED KINGDOM PASSPORT
Document type: Proof of ID
Name: David Wei Chen
Date of birth: 22/11/1979
Passport number: 519384772
Expiry: 04/2031`
      }
    ]
  }
];
