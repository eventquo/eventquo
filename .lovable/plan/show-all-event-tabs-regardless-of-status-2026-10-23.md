# Show all event tabs regardless of status

Right now, on an event page, most tabs (Budget, To-Dos, Floor Plans, Day Planner, Client Approvals, Shot List, Gallery, Sneak Peek, Sessions, Tech Rider, Music, Emcee Script, Cues, Cloud Files) only appear once the event is Booked or Complete. New users exploring a fresh event never see these tools.

## What changes
- All event tabs show for every status (Inquiry, Booking, etc.), still respecting each account's QuoMode tab settings and add-ons.
- The Cover Photo header and Event Files card also show for all statuses, so the event page looks complete from the start.

## What stays the same
- "Create / New Booking Link" and "Copy Booking Link" buttons still only show before the event is Booked or Complete.
- Booking Link History still hides once Booked or Complete.
- "Sign Off Event" still only shows when Booked.

## Technical details
- `src/pages/admin/AdminTripDetail.tsx`: drop the `bc` (booked/complete) condition from the tab list (~782-800) and from the matching tab content render checks (~871-948); remove the status condition on the cover photo (~982) and Event Files card (~1352). Leave booking-link conditions (~1033, 1038, 1455) and sign-off (~1028) untouched.
