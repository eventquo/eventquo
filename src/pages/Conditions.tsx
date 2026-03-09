import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";

const Conditions = () => (
  <>
    <Helmet>
      <title>Terms of Service | EventQuo</title>
      <meta name="description" content="EventQuo Terms of Service — Master Service Agreement governing your use of the EventQuo platform." />
    </Helmet>
    <Navbar />
    <main className="pt-24 pb-16 min-h-screen bg-background">
      <div className="container mx-auto px-6 max-w-3xl prose prose-neutral dark:prose-invert">
        <h1 className="text-3xl font-serif font-bold text-foreground mb-4">Terms of Service</h1>
        <p className="text-muted-foreground text-sm mb-8">Last Updated: March 9, 2026</p>

        <p>
          Welcome to EventQuo. The following document is intended to explain our obligations as a service provider and your obligations as a user or subscriber.
        </p>
        <p>
          This <strong>Master Service Agreement</strong>, any applicable Order Forms, Exhibits, and/or Addenda hereto (collectively, the "<strong>Agreement</strong>") is a legal agreement between you ("<strong>Client</strong>") and <strong>EventQuo</strong> (defined below) to purchase access to the <strong>EventQuo Platform</strong> (defined below) and the related subscription services and other services that EventQuo may provide to Client (collectively, the "<strong>Services</strong>"). This Agreement governs the use of the Services EventQuo provides to you.
        </p>
        <p>
          "<strong>EventQuo</strong>" means EventQuo Inc., a corporation registered in British Columbia, Canada.
        </p>
        <p>
          "<strong>EventQuo Platform</strong>" means collectively and individually, <a href="https://www.eventquo.com" className="text-accent hover:underline">https://www.eventquo.com</a> and any of its subdomains, and any websites, platforms, software, portals, applications, and APIs owned or operated by EventQuo, and all updates, upgrades, and other derivative works related to the software that EventQuo develops, deploys, or makes available to Client during the Term of this Agreement.
        </p>
        <p className="uppercase text-sm font-sans font-semibold">
          BY ACCESSING OR USING THE SERVICES, YOU REPRESENT THAT YOU ARE AUTHORIZED TO ACCEPT THIS AGREEMENT ON CLIENT'S BEHALF, AND YOU ACCEPT THE TERMS AND CONDITIONS OF THIS AGREEMENT AND THE TERMS AND CONDITIONS OF EVENTQUO'S{" "}
          <Link to="/privacy" className="text-accent hover:underline">PRIVACY POLICY</Link>.
          IF YOU DO NOT ACCEPT ALL OF THE TERMS AND CONDITIONS OF THIS AGREEMENT, YOU ARE PROHIBITED FROM ACCESSING THE SERVICES. THE SERVICES ARE OFFERED AND AVAILABLE TO USERS WHO ARE EIGHTEEN (18) YEARS OF AGE OR OLDER.
        </p>

        <h2>1. Services and Terms</h2>
        <h3>1.1 Grant of Access</h3>
        <p>
          Subject to the terms and conditions of this Agreement, EventQuo grants to Client a limited, non-exclusive, revocable, non-transferable, and non-sublicensable right for Client's authorized employees, agents, representatives, consultants, and contractors ("<strong>Authorized Users</strong>") to access and use the Services during the Term for Client's internal business purposes only in accordance with the Documentation. Each Authorized User must keep their login credentials confidential and not share them with anyone else. Client is responsible for their Authorized Users' compliance with this Agreement and actions taken through their accounts.
        </p>
        <h3>1.2 Reservation of Rights</h3>
        <p>
          Access to the Services is provided on a limited term basis. All rights not specifically granted to Client hereunder are reserved by EventQuo. Nothing herein shall prevent EventQuo from providing the Services to other parties.
        </p>
        <h3>1.3 Feedback</h3>
        <p>
          If Client provides EventQuo with feedback or suggestions regarding the Services ("<strong>Feedback</strong>"), EventQuo may use Feedback without restriction or obligation. Client hereby irrevocably assigns ownership of any and all Feedback to EventQuo.
        </p>
        <h3>1.4 Anonymized Data</h3>
        <p>
          As between Client and EventQuo, EventQuo owns all rights, title, and interest in and to information which does not relate to an identified or identifiable natural person, or personal information rendered anonymous ("<strong>Anonymized Data</strong>"). EventQuo may use Anonymized Data during the Term and thereafter for any lawful purpose, including maintaining and improving the Services.
        </p>
        <h3>1.5 Third-Party Providers</h3>
        <p>
          Client's use of any platform, add-on, service, or product not provided by EventQuo that Client chooses to integrate or enable for use with the Services ("<strong>Third-Party Provider</strong>") shall be subject to the terms and conditions of Client's agreement with such third party. EventQuo does not control and is not responsible for Client's use of any Third-Party Provider.
        </p>

        <h2>2. Prohibitions</h2>
        <p>
          Under no circumstances may Client or any Authorized User modify, decompile, reverse engineer, decrypt, or otherwise seek to recreate the source code of the Services, or grant any other person or entity the right to do so, without EventQuo's advance written consent. Client and Authorized Users will not:
        </p>
        <ul>
          <li>Modify, copy, duplicate, reproduce, license, sublicense, sell, assign, transfer, distribute, or make available the Services to any third party;</li>
          <li>Use the Services in a service bureau or outsourcing arrangement to process data on behalf of any third party;</li>
          <li>Publish, post, upload, or transmit any unlawful, false, offensive, defamatory, or infringing data;</li>
          <li>Use security testing tools to probe, scan, or attempt to penetrate the security of EventQuo without prior written consent;</li>
          <li>Attempt to gain unauthorized access to the Services or other customer data;</li>
          <li>Use automated systems, including "robots" or "spiders," to access the Services; or</li>
          <li>Use the Services in violation of any applicable law or regulation.</li>
        </ul>

        <h2>3. Suspension</h2>
        <p>
          EventQuo may, at its sole discretion, suspend Client's use of the Services if EventQuo determines that (a) Client breaches any terms of this Agreement, (b) Client's account is thirty (30) days or more overdue for payment after being notified, or (c) Client's use of the Services risks harm to other customers or the security, availability, or integrity of the Services.
        </p>

        <h2>4. Client Data</h2>
        <h3>4.1 Ownership</h3>
        <p>
          Use of the Services may involve EventQuo's receipt, processing, and storage of data input by Client, Authorized Users, and Client's end-user customers ("<strong>Client Data</strong>"). Client represents and warrants that Client owns or has the necessary licenses, rights, consents, and permissions to collect, use, and authorize EventQuo to use all Client Data as contemplated hereunder.
        </p>
        <h3>4.2 License to Client Data</h3>
        <p>
          Client hereby grants EventQuo the worldwide, non-exclusive right to use, copy, store, transmit, display, modify, and create derivative works of Client Data as necessary to provide the Services under this Agreement.
        </p>
        <h3>4.3 Accuracy</h3>
        <p>
          Client is solely responsible for the accuracy, content, currency, completeness, and delivery of all Client Data.
        </p>
        <h3>4.4 Return of Client Data</h3>
        <p>
          Upon termination or expiration of this Agreement, or at Client's request, EventQuo shall provide access to all Client Data in a commonly used machine-readable format. EventQuo shall provide access to the Client Data for no more than thirty (30) days after the termination or expiration of the Agreement. After this thirty (30) day period, EventQuo may delete Client Data in accordance with its standard procedures.
        </p>

        <h2>5. Payment</h2>
        <h3>5.1 Fees and Expenses</h3>
        <p>
          Client's use of the Services is subject to prompt payment of all fees and other amounts ("<strong>Fees</strong>") as described in each applicable subscription plan or order. EventQuo reserves the right to adjust Fees at any time without prior notice. Subscription Fees are not locked in at any rate unless explicitly granted in writing by EventQuo. All Fees are nonrefundable and non-cancellable, except as expressly provided in this Agreement, and are exclusive of taxes. Late payments are subject to a service charge of 1.5% per month (18% per annum), or the maximum amount allowed by law, whichever is more.
        </p>
        <h3>5.2 Taxes</h3>
        <p>
          Client is responsible for any sales, use, goods and services taxes (GST), harmonized sales taxes (HST), value-added, withholding, or similar taxes or levies that apply, whether domestic or foreign ("<strong>Taxes</strong>"), other than EventQuo's income tax. Fees are exclusive of Taxes.
        </p>

        <h2>6. Client Obligations</h2>
        <h3>6.1 Client Contact</h3>
        <p>
          Client will cooperate with EventQuo in all matters relating to the Services and appoint a primary contact who will have the authority to act on behalf of Client for matters pertaining to this Agreement.
        </p>
        <h3>6.2 Requirements</h3>
        <p>
          Client shall be responsible for providing and maintaining all necessary hardware, software, telecommunications and internet access connections, and other equipment, programs, and services required to access and use the Services.
        </p>

        <h2>7. Proprietary Rights</h2>
        <h3>7.1 EventQuo IP</h3>
        <p>
          EventQuo and its licensors own all rights, title, and interest in and to the Services, including all modifications, improvements, updates, derivative works, and Feedback. Client has no rights in or to the Services except the limited right to access and use the Services as expressly set forth in this Agreement. All content, trademarks, logos, and technology on the Platform are owned by EventQuo or its licensors.
        </p>
        <h3>7.2 Client IP</h3>
        <p>
          As between Client and EventQuo, Client retains all rights, title, and interest in and to the Client Data.
        </p>

        <h2>8. Confidentiality</h2>
        <p>
          During the Term and for a period of three (3) years after termination, each party shall protect the other's Confidential Information using at least the same degree of care as it uses for its own confidential information, but no less than a reasonable standard of care. Confidential Information may be disclosed only to a party's employees and contractors who need it to fulfill obligations under this Agreement.
        </p>

        <h2>9. Representations and Warranties</h2>
        <p>
          Each party represents and warrants that (a) it has validly entered into this Agreement, (b) it has the legal power and authority to perform its obligations under this Agreement, and (c) its performance will not conflict with any agreement with a third party.
        </p>

        <h2>10. Disclaimer of Warranties</h2>
        <p className="uppercase text-sm font-sans">
          EXCEPT AS EXPRESSLY PROVIDED IN THIS AGREEMENT, THE SERVICES ARE PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING, WITHOUT LIMITATION, ANY IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, AND NON-INFRINGEMENT. EVENTQUO DOES NOT WARRANT THAT THE SERVICES WILL BE UNINTERRUPTED, ERROR-FREE, OR COMPLETELY SECURE.
        </p>

        <h2>11. Limitation of Liability</h2>
        <p className="uppercase text-sm font-sans">
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, IN NO EVENT SHALL EVENTQUO BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, REVENUE, DATA, OR GOODWILL, ARISING OUT OF OR IN CONNECTION WITH THIS AGREEMENT OR THE SERVICES. EVENTQUO'S TOTAL AGGREGATE LIABILITY ARISING OUT OF OR RELATED TO THIS AGREEMENT SHALL NOT EXCEED THE TOTAL FEES PAID BY CLIENT TO EVENTQUO DURING THE TWELVE (12) MONTH PERIOD IMMEDIATELY PRECEDING THE EVENT GIVING RISE TO THE CLAIM.
        </p>

        <h2>12. Indemnification</h2>
        <h3>12.1 By Client</h3>
        <p>
          Client shall indemnify, defend, and hold harmless EventQuo, its officers, directors, employees, agents, and affiliates from and against any and all claims, damages, losses, liabilities, costs, and expenses (including reasonable attorneys' fees) arising out of or relating to (a) Client's use of the Services, (b) Client Data, or (c) Client's breach of this Agreement.
        </p>
        <h3>12.2 By EventQuo</h3>
        <p>
          EventQuo shall indemnify, defend, and hold harmless Client from and against any third-party claims alleging that the Services, as provided by EventQuo, infringe such third party's intellectual property rights, provided that Client promptly notifies EventQuo of the claim and cooperates in the defense.
        </p>

        <h2>13. Term and Termination</h2>
        <h3>13.1 Term</h3>
        <p>
          This Agreement commences on the Effective Date and continues until terminated in accordance with its terms. The initial subscription term shall be as set forth in the applicable order or subscription plan and shall automatically renew for successive periods of the same length unless either party provides written notice of non-renewal at least thirty (30) days before the end of the then-current term.
        </p>
        <h3>13.2 Termination for Cause</h3>
        <p>
          Either party may terminate this Agreement if the other party materially breaches this Agreement and fails to cure such breach within thirty (30) days of receiving written notice. EventQuo may also terminate this Agreement immediately if Client fails to pay any Fees within thirty (30) days after being notified of non-payment.
        </p>
        <h3>13.3 Termination for Convenience</h3>
        <p>
          Either party may terminate this Agreement for any reason by providing thirty (30) days' written notice. No refunds shall be issued for the remaining portion of any prepaid subscription period.
        </p>
        <h3>13.4 Effect of Termination</h3>
        <p>
          Upon termination, Client's access to the Services shall cease. Sections regarding payment, proprietary rights, confidentiality, limitation of liability, indemnification, and general provisions shall survive termination.
        </p>

        <h2>14. Beta Program Terms</h2>
        <p>
          If Client participates in EventQuo's Beta Program, the following additional terms apply: (a) Beta access is provided "as is" with no warranties of any kind; (b) EventQuo may modify, suspend, or discontinue the Beta Program at any time without notice; (c) Beta Founder pricing and benefits are offered at EventQuo's discretion and may be modified or revoked; (d) Client agrees to provide constructive feedback and report bugs; (e) Beta features may differ substantially from the final release.
        </p>

        <h2>15. Class Action Waiver</h2>
        <p className="uppercase text-sm font-sans">
          THIS SECTION CONTAINS A BINDING CLASS ACTION WAIVER. IT AFFECTS YOUR RIGHTS ABOUT HOW TO RESOLVE ANY DISPUTE WITH US. TO THE EXTENT PERMITTED BY APPLICABLE LAW, CLIENT MAY ONLY BRING CLAIMS RELATED TO THIS AGREEMENT ON ITS OWN BEHALF AND NOT ON A CLASS OR COLLECTIVE BASIS. CLIENT AGREES THAT IT WILL NOT PARTICIPATE IN ANY CLASS OR COLLECTIVE ACTION OR AS A MEMBER OF ANY SUCH CLASS OR COLLECTIVE PROCEEDING. CLIENT ALSO AGREES NOT TO PARTICIPATE IN CLAIMS BROUGHT IN A PRIVATE ATTORNEY GENERAL OR REPRESENTATIVE CAPACITY.
        </p>

        <h2>16. General Provisions</h2>
        <h3>16.1 Relationship of the Parties</h3>
        <p>The parties are independent contractors, not agents, partners, or joint venturers.</p>
        <h3>16.2 Assignment</h3>
        <p>
          Neither party may assign this Agreement without the prior written consent of the other party, except that either party may assign this Agreement in connection with a merger, reorganization, acquisition, or other transfer of all or substantially all its assets or voting securities.
        </p>
        <h3>16.3 Entire Agreement</h3>
        <p>
          This Agreement is the parties' entire agreement regarding its subject matter and supersedes any prior or contemporaneous agreements or communications, whether written or oral.
        </p>
        <h3>16.4 Updates to Agreement</h3>
        <p>
          EventQuo reserves the right to revise and update the terms of this Agreement, to modify or discontinue the Services (or any part thereof) at any time with or without notice. All revisions are effective immediately when posted. Client agrees to review the latest version periodically. Continued use of the Services after revisions constitutes acceptance.
        </p>
        <h3>16.5 Governing Law</h3>
        <p>
          This Agreement shall be governed by and construed in accordance with the laws of British Columbia, Canada, excluding rules governing conflicts of law. The courts in British Columbia, Canada shall have exclusive jurisdiction to adjudicate any dispute arising out of this Agreement.
        </p>
        <h3>16.6 Force Majeure</h3>
        <p>
          Neither party is liable for any delay or failure to perform obligations (except payment obligations) due to events beyond reasonable control, such as natural disasters, war, acts of terrorism, Internet or utility failures, or government action.
        </p>
        <h3>16.7 Severability</h3>
        <p>
          If any provision of this Agreement is held invalid by a court of competent jurisdiction, it will be limited to the minimum extent necessary, so the rest of this Agreement remains in full force and effect.
        </p>
        <h3>16.8 Waiver</h3>
        <p>
          Waiver by a party of any breach of any provision of this Agreement must be in writing and cannot be implied from conduct.
        </p>
        <h3>16.9 Notices</h3>
        <p>
          Notices to Client will be sent to the email address associated with Client's account. Notices to EventQuo shall be sent to{" "}
          <a href="mailto:hello@eventquo.com" className="text-accent hover:underline">hello@eventquo.com</a>.
        </p>

        <h2>17. Contact</h2>
        <p>
          For questions regarding these Terms of Service, contact us at{" "}
          <a href="mailto:hello@eventquo.com" className="text-accent hover:underline">hello@eventquo.com</a>.
        </p>
      </div>
    </main>
    <Footer />
  </>
);

export default Conditions;
